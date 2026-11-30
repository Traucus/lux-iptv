import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { EventEmitter } from 'node:events';
import { IngestOrchestrator } from '../../src/main/services/ingest-orchestrator';
import { fetchM3U } from '../../src/main/services/m3u-client';
import { fetchJson } from '../../src/main/services/xtream-client/http';
import { fetchXtreamLive, fetchXtreamVod, fetchXtreamSeries } from '../../src/main/services/xtream-client';

class FakeWorker extends EventEmitter {
  postMessage = vi.fn();
  terminate = vi.fn();
}

const workers = vi.hoisted(() => ({ current: [] as FakeWorker[] }));

vi.mock('worker_threads', async () => {
  const actual = await vi.importActual<typeof import('worker_threads')>('worker_threads');
  return {
    ...actual,
    Worker: vi.fn().mockImplementation(() => {
      const worker = new FakeWorker();
      workers.current.push(worker);
      return worker;
    }),
  };
});

const START = {
  source: 'm3u' as const,
  url: 'https://example.com/playlist.m3u',
  listName: 'Test',
};

function counts(extra: { aborted?: boolean } = {}) {
  return { live: 1, movies: 2, series: 3, radio: 0, total: 6, ...extra };
}

describe('ingest lifecycle', () => {
  let orchestrator: IngestOrchestrator;
  let send: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    workers.current = [];
    send = vi.fn();
    orchestrator = new IngestOrchestrator({ webContents: { send } } as unknown as Electron.BrowserWindow);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('keeps a non-terminal phase while the job is running', () => {
    const { jobId } = orchestrator.start(START);
    const phase = orchestrator.getProgress(jobId)?.phase;
    expect(phase).toBeDefined();
    expect(phase).not.toBe('DONE');
    expect(phase).not.toBe('ERROR');
    expect(phase).not.toBe('CANCELLED');
  });

  it('reloads the snapshot before success notifications and keeps DONE after the worker is cleared', () => {
    const order: string[] = [];
    send.mockImplementation((channel: string) => {
      order.push(channel);
    });
    orchestrator.setDb({ reload: () => order.push('reload') } as never);
    const { jobId } = orchestrator.start(START);
    const worker = workers.current[0];
    if (!worker) throw new Error('expected worker');

    worker.emit('message', {
      type: 'DONE',
      jobId,
      counts: counts(),
      durationMs: 40,
    });

    expect(order.slice(0, 4)).toEqual([
      'reload',
      'ingest:progress',
      'ingest:done',
      'catalog:ingestion-complete',
    ]);
    expect(send).toHaveBeenCalledWith('ingest:progress', expect.objectContaining({
      jobId,
      phase: 'DONE',
      live: 1,
      movies: 2,
      series: 3,
      radio: 0,
      total: 6,
    }));
    expect(orchestrator.getProgress(jobId)?.phase).toBe('DONE');
    expect(worker.terminate).toHaveBeenCalled();
  });

  it('treats CANCELLED as cancelled and does not announce success', () => {
    const { jobId } = orchestrator.start(START);
    const worker = workers.current[0];
    if (!worker) throw new Error('expected worker');

    worker.emit('message', {
      type: 'CANCELLED',
      jobId,
      counts: counts(),
      durationMs: 12,
    });

    expect(orchestrator.getProgress(jobId)?.phase).toBe('CANCELLED');
    expect(send).not.toHaveBeenCalledWith('ingest:done', expect.anything());
    expect(send).not.toHaveBeenCalledWith('catalog:ingestion-complete', expect.anything());
    expect(send).toHaveBeenCalledWith('ingest:progress', expect.objectContaining({
      phase: 'CANCELLED',
      live: 1,
      movies: 2,
      series: 3,
    }));
  });

  it('treats legacy DONE plus counts.aborted as cancelled, never success', () => {
    const { jobId } = orchestrator.start(START);
    const worker = workers.current[0];
    if (!worker) throw new Error('expected worker');

    worker.emit('message', {
      type: 'DONE',
      jobId,
      counts: counts({ aborted: true }),
      durationMs: 8,
    });

    expect(orchestrator.getProgress(jobId)?.phase).toBe('CANCELLED');
    expect(send).not.toHaveBeenCalledWith('ingest:done', expect.anything());
    expect(send).not.toHaveBeenCalledWith('catalog:ingestion-complete', expect.anything());
  });

  it('publishes a flat ERROR progress payload that getProgress can still read', () => {
    const { jobId } = orchestrator.start(START);
    const worker = workers.current[0];
    if (!worker) throw new Error('expected worker');

    worker.emit('error', new Error('worker exploded'));

    expect(send).toHaveBeenCalledWith('ingest:progress', {
      jobId,
      phase: 'ERROR',
      live: 0,
      movies: 0,
      series: 0,
      radio: 0,
      total: 0,
      message: 'worker exploded',
      errorMessage: 'worker exploded',
    });
    expect(orchestrator.getProgress(jobId)).toEqual(expect.objectContaining({
      phase: 'ERROR',
      message: 'worker exploded',
    }));
    expect(send).not.toHaveBeenCalledWith('catalog:ingestion-complete', expect.anything());
  });

  it.each([
    ['HTTP_401: <html>/player_api.php?username=maria&password=s3cr3t</html>', 'HTTP_401'],
    ['PARSE_ERROR: Response is not JSON (user maria s3cr3t)', 'PARSE_ERROR: Response is not JSON'],
    ['Request cannot include credentials: http://maria:s3cr3t@host/list.m3u', 'Request cannot include credentials: [url]'],
    ['Failed to parse URL from host/player_api.php?username=maria&password=s3cr3t', 'Failed to parse URL from host/player_api.php?username=[hidden]&password=[hidden]'],
    ['Request cannot include credentials: http://maria:s3 cr3t@host/list.m3u', 'Request cannot include credentials: [url]'],
    ['Failed to parse URL from host/player_api.php?password=cr3t s3cr3t', 'Failed to parse URL from host/player_api.php?password=[hidden]'],
    ['CONNECTION_ERROR: Xtream API timed out after 15000ms', 'CONNECTION_ERROR: Xtream API timed out after 15000ms'],
  ])('keeps provider credentials out of what reaches the renderer: %s', (raw, shown) => {
    const { jobId } = orchestrator.start(START);
    workers.current[0]?.emit('message', {
      type: 'ERROR',
      jobId,
      code: 'CONNECTION_ERROR',
      message: raw,
      retryable: true,
    });

    expect(orchestrator.getProgress(jobId)?.message).toBe(shown);
    expect(JSON.stringify(send.mock.calls)).not.toMatch(/s3cr3t|maria/);
  });

  it('ignores a late error or message from a worker that no longer owns the job', async () => {
    const first = orchestrator.start(START);
    const stale = workers.current[0];
    if (!stale) throw new Error('expected worker');
    stale.terminate.mockResolvedValue(0);
    stale.emit('message', {
      type: 'DONE',
      jobId: first.jobId,
      counts: counts(),
      durationMs: 5,
    });
    await Promise.resolve();
    await Promise.resolve();

    const next = orchestrator.start({ ...START, url: 'https://example.com/next.m3u' });
    const current = workers.current[1];
    if (!current) throw new Error('expected second worker');

    stale.emit('error', new Error('stale worker'));
    stale.emit('message', {
      type: 'ERROR',
      jobId: next.jobId,
      code: 'DB_ERROR',
      message: 'stale message',
      retryable: false,
    });
    stale.emit('message', {
      type: 'DONE',
      jobId: next.jobId,
      counts: counts(),
      durationMs: 1,
    });

    expect(orchestrator.getProgress(next.jobId)?.phase).not.toBe('ERROR');
    expect(orchestrator.getProgress(next.jobId)?.phase).not.toBe('DONE');
    expect(current.terminate).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalledWith('ingest:done', expect.objectContaining({ jobId: next.jobId }));
  });

  it('rejects start with INGEST_IN_PROGRESS until the current worker finishes terminating', async () => {
    const { jobId } = orchestrator.start(START);
    const worker = workers.current[0];
    if (!worker) throw new Error('expected worker');
    let release: (value: number) => void = () => undefined;
    const gate = new Promise<number>((resolve) => {
      release = resolve;
    });
    worker.terminate.mockReturnValue(gate);

    worker.emit('message', {
      type: 'DONE',
      jobId,
      counts: counts(),
      durationMs: 3,
    });

    expect(() => orchestrator.start({ ...START, url: 'https://example.com/other.m3u' })).toThrow(/INGEST_IN_PROGRESS/);
    release(0);
    await gate;
    await Promise.resolve();
    expect(() => orchestrator.start({ ...START, url: 'https://example.com/other.m3u' })).not.toThrow();
  });

  it('does not report an already-cancelled fetch as a connection failure', async () => {
    const controller = new AbortController();
    controller.abort();
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)));

    await expect(fetchM3U('https://example.com/slow.m3u', {
      timeoutMs: 50,
      signal: controller.signal,
    })).rejects.toSatisfy((err: unknown) => {
      const message = err instanceof Error ? err.message : String(err);
      return !/CONNECTION_ERROR|timed out/i.test(message);
    });
    await expect(fetchJson('https://example.com/player_api.php', 50, controller.signal)).rejects.toSatisfy((err: unknown) => {
      const message = err instanceof Error ? err.message : String(err);
      return !/CONNECTION_ERROR|timed out/i.test(message);
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  const credentials = { server: 'https://panel.example.com', username: 'user', password: 'pass' };

  it.each<[string, (signal: AbortSignal) => Promise<unknown>]>([
    ['fetchM3U', (signal) => fetchM3U('https://example.com/slow.m3u', { signal })],
    ['fetchJson', (signal) => fetchJson('https://example.com/player_api.php', 15000, signal)],
    ['fetchXtreamLive', (signal) => fetchXtreamLive(credentials, undefined, signal)],
    ['fetchXtreamVod', (signal) => fetchXtreamVod(credentials, undefined, signal)],
    ['fetchXtreamSeries', (signal) => fetchXtreamSeries(credentials, undefined, signal)],
  ])('%s aborts the request that is already in flight', async (_name, run) => {
    const requestSignals: AbortSignal[] = [];
    // Never settles on its own: only an abort that reaches fetch can end it.
    vi.stubGlobal('fetch', vi.fn((_url: string, init?: { signal?: AbortSignal }) => new Promise((_resolve, reject) => {
      const signal = init?.signal;
      if (!signal) return;
      requestSignals.push(signal);
      signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
    })));
    const controller = new AbortController();

    const pending = run(controller.signal);
    const outcome = expect(pending).rejects.toHaveProperty('name', 'AbortError');
    controller.abort();

    expect(requestSignals.length).toBeGreaterThan(0);
    expect(requestSignals.every((signal) => signal.aborted)).toBe(true);
    await outcome;
  });
});
