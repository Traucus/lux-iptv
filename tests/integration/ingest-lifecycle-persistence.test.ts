import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createSqlJsDb, initSqlJsModule, SqlJsCompatDb } from '../../src/main/db/sqljs-adapter';
import { setIngestAborted } from '../../src/main/workers/ingest-worker/abort';
import { runIngestion } from '../../src/main/workers/ingest-worker/pipeline';

const timeline: string[] = [];
const messages: Array<Record<string, unknown>> = [];

vi.mock('worker_threads', () => ({
  parentPort: {
    postMessage(message: { type: string } & Record<string, unknown>) {
      timeline.push(`msg:${message.type}`);
      messages.push(message);
    },
  },
  workerData: { jobId: 'life-job' },
}));

const PLAYLIST = `#EXTM3U
#EXTINF:-1 group-title="News",CNN
https://stream.example.com/live/cnn.ts
`;

describe('ingest lifecycle persistence', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    timeline.length = 0;
    messages.length = 0;
    setIngestAborted(false);
  });

  function recordClose(): void {
    const originalClose = SqlJsCompatDb.prototype.close;
    vi.spyOn(SqlJsCompatDb.prototype, 'close').mockImplementation(function closeAndRecord(this: SqlJsCompatDb) {
      timeline.push('close');
      return originalClose.call(this);
    });
  }

  it('closes and flushes before DONE, then reopens the same file and reads the row', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'lux-ingest-life-'));
    const dbPath = join(dir, 'catalog.db');
    recordClose();
    vi.stubGlobal('fetch', vi.fn(async () => new Response(PLAYLIST, { status: 200 })));

    await runIngestion({
      jobId: 'life-job',
      source: 'm3u',
      url: 'https://example.com/playlist.m3u',
      dbPath,
    });

    const closeAt = timeline.indexOf('close');
    const doneAt = timeline.indexOf('msg:DONE');
    expect(closeAt).toBeGreaterThanOrEqual(0);
    expect(doneAt).toBeGreaterThan(closeAt);
    expect(timeline).not.toContain('msg:CANCELLED');

    await initSqlJsModule();
    const reopened = createSqlJsDb(dbPath);
    const row = reopened.prepare('SELECT name FROM live_channels WHERE url = ?').get(
      'https://stream.example.com/live/cnn.ts',
    ) as { name: string } | undefined;
    reopened.close();
    expect(row?.name).toBe('CNN');
  });

  it('stops a cancelled in-flight fetch without success or connection-failure messages', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'lux-ingest-cancel-'));
    const dbPath = join(dir, 'catalog.db');
    recordClose();
    // Never settles on its own: only the pipeline's signal reaching fetch can end it.
    const requestSignals: AbortSignal[] = [];
    vi.stubGlobal('fetch', vi.fn((_url: string, init?: { signal?: AbortSignal }) => new Promise((_resolve, reject) => {
      const signal = init?.signal;
      if (!signal) return;
      requestSignals.push(signal);
      signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
    })));

    const pending = runIngestion({
      jobId: 'life-job',
      source: 'm3u',
      url: 'https://example.com/playlist.m3u',
      dbPath,
    });
    await vi.waitFor(() => expect(requestSignals).toHaveLength(1));
    setIngestAborted(true);
    expect(requestSignals[0]?.aborted).toBe(true);
    await expect(pending).resolves.toEqual(expect.objectContaining({ aborted: true }));

    const closeAt = timeline.indexOf('close');
    const cancelledAt = timeline.indexOf('msg:CANCELLED');
    expect(closeAt).toBeGreaterThanOrEqual(0);
    expect(cancelledAt).toBeGreaterThan(closeAt);
    expect(timeline).not.toContain('msg:DONE');
    expect(timeline).not.toContain('msg:ERROR');
  });

  it.each(['live', 'vod', 'series'])('cancels the Xtream %s download through the pipeline signal', async (section) => {
    const dir = mkdtempSync(join(tmpdir(), 'lux-ingest-xtream-cancel-'));
    const hanging: AbortSignal[] = [];
    vi.stubGlobal('fetch', vi.fn((url: string, init?: { signal?: AbortSignal }) => {
      const action = new URL(url).searchParams.get('action') ?? '';
      if (!action.includes(section)) return Promise.resolve(new Response('[]', { status: 200 }));
      // This section never settles on its own: only the signal reaching fetch can end it.
      return new Promise((_resolve, reject) => {
        const signal = init?.signal;
        if (!signal) return;
        hanging.push(signal);
        signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
      });
    }));

    const pending = runIngestion({
      jobId: 'life-job',
      source: 'xtream',
      credentials: { server: 'https://panel.example.com', username: 'user', password: 'pass' },
      dbPath: join(dir, 'catalog.db'),
    });
    await vi.waitFor(() => expect(hanging).toHaveLength(2));
    setIngestAborted(true);

    expect(hanging.every((signal) => signal.aborted)).toBe(true);
    await expect(pending).resolves.toEqual(expect.objectContaining({ aborted: true }));
    expect(timeline).not.toContain('msg:ERROR');
    expect(timeline).not.toContain('msg:DONE');
  });

  it('reports a provider failure as a retryable ERROR, never as success', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'lux-ingest-fail-'));
    recordClose();
    vi.stubGlobal('fetch', vi.fn(async () => new Response('down', { status: 500 })));

    await expect(
      runIngestion({
        jobId: 'life-job',
        source: 'm3u',
        url: 'https://example.com/playlist.m3u',
        dbPath: join(dir, 'catalog.db'),
      }),
    ).rejects.toThrow();

    const failure = messages.find((message) => message.type === 'ERROR');
    expect(failure).toEqual(expect.objectContaining({ code: 'CONNECTION_ERROR', retryable: true }));
    expect(timeline.indexOf('msg:ERROR')).toBeGreaterThan(timeline.indexOf('close'));
    expect(timeline).not.toContain('msg:DONE');
    expect(timeline).not.toContain('msg:CANCELLED');
  });

  it('persists the three Xtream sections and closes before DONE', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'lux-ingest-xtream-'));
    const dbPath = join(dir, 'catalog.db');
    recordClose();
    const category = [{ category_id: '1', category_name: 'General' }];
    const byAction: Record<string, unknown> = {
      get_live_categories: category,
      get_live_streams: [{ stream_id: 1, name: 'Live One', category_id: '1' }],
      get_vod_categories: category,
      get_vod_streams: [{ stream_id: 2, name: 'Movie One', category_id: '1', container_extension: 'mp4' }],
      get_series_categories: category,
      get_series: [{ series_id: 3, name: 'Show One', category_id: '1' }],
    };
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      const action = new URL(url).searchParams.get('action') ?? '';
      return new Response(JSON.stringify(byAction[action]), { status: 200 });
    }));

    const counts = await runIngestion({
      jobId: 'life-job',
      source: 'xtream',
      credentials: { server: 'https://panel.example.com', username: 'user', password: 'pass' },
      dbPath,
    });

    expect(counts).toEqual(expect.objectContaining({ live: 1, movies: 1, series: 1 }));
    expect(timeline.indexOf('msg:DONE')).toBeGreaterThan(timeline.indexOf('close'));
    expect(timeline).not.toContain('msg:ERROR');

    await initSqlJsModule();
    const reopened = createSqlJsDb(dbPath);
    const names = ['live_channels', 'vod_movies', 'series'].map(
      (table) => (reopened.prepare(`SELECT name FROM ${table}`).get() as { name: string } | undefined)?.name,
    );
    reopened.close();
    expect(names).toEqual(['Live One', 'Movie One', 'Show One']);
  });
});
