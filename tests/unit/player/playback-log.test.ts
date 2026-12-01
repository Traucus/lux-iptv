import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { IpcMain } from 'electron';
import { createPlaybackRecorder } from '../../../src/main/player/playback-log';
import { createLibmpvEngine } from '../../../src/main/player/libmpv-engine';
import { registerPlayerHandlers } from '../../../src/main/ipc/handlers/player';

const url = 'http://panel.proveedor.com/live/maria/Pa55word/9.ts';
let dir: string;
let file: string;

beforeEach(() => {
  vi.useFakeTimers();
  dir = mkdtempSync(join(tmpdir(), 'lux-playback-log-'));
  file = join(dir, 'logs', 'playback.log');
});

afterEach(() => {
  vi.useRealTimers();
  rmSync(dir, { recursive: true, force: true });
});

function fakeSource() {
  const pending: string[] = [];
  let time = 0;
  return {
    pending,
    readLog: vi.fn(() => pending.splice(0)),
    sample: vi.fn((): Record<string, string> => ({ 'time-pos': String(time++), 'paused-for-cache': 'no' })),
  };
}

const read = () => readFileSync(file, 'utf8');
const request = { type: 'live', id: 9, url, headers: { Referer: 'http://ref.proveedor.com' } };

describe('playback recorder', () => {
  it('writes the player messages and a status line per second, without account data', () => {
    const source = fakeSource();
    const recorder = createPlaybackRecorder({ filePath: file, source });
    recorder.begin(request).opened(true);
    source.pending.push(`ffmpeg error: Opening ${url} failed: HTTP error 458`);
    source.pending.push('cplayer info:  Title: Pelicula Secreta');
    vi.advanceTimersByTime(2000);
    recorder.end();

    const text = read();
    expect(text).toMatch(/=== play type=live id=9 scheme=http file=\.ts headers=Referer/);
    expect(text).toContain('ffmpeg error: Opening _ failed: HTTP error 458');
    expect(text).toContain('sample time-pos=0 paused-for-cache=no');
    expect(text).toContain('sample time-pos=1');
    for (const secret of ['maria', 'Pa55word', 'proveedor', 'Secreta']) expect(text).not.toContain(secret);
  });

  it('does not ask for the status while the stream is still opening', () => {
    const source = fakeSource();
    const recorder = createPlaybackRecorder({ filePath: file, source });
    const playback = recorder.begin(request);
    source.pending.push('curl warn: Connection timed out');
    vi.advanceTimersByTime(3000);
    expect(source.sample).not.toHaveBeenCalled();
    expect(read()).toContain('Connection timed out');
    playback.opened(false, 'libmpv-open-failed');
    vi.advanceTimersByTime(3000);
    expect(source.sample).not.toHaveBeenCalled();
    expect(read()).toContain('open ok=false kind=libmpv-open-failed');
  });

  it('has the messages on disk before it asks for the status', () => {
    const source = fakeSource();
    let onDisk = '';
    source.sample.mockImplementation(() => {
      onDisk = read();
      throw new Error('native failure');
    });
    const recorder = createPlaybackRecorder({ filePath: file, source });
    recorder.begin(request).opened(true);
    source.pending.push('vd error: decoder failed');
    vi.advanceTimersByTime(1000);
    expect(onDisk).toContain('decoder failed');
  });

  it('ignores the late result of a playback that was replaced', () => {
    const recorder = createPlaybackRecorder({ filePath: file, source: fakeSource() });
    const first = recorder.begin(request);
    recorder.begin({ ...request, id: 10 });
    first.opened(false, 'libmpv-open-failed');
    expect(read()).not.toContain('open ok=false');
  });

  it('writes only identifiers as status values', () => {
    const source = fakeSource();
    source.sample.mockReturnValue({ 'file-format': 'hls', 'media-title': 'Una Pelicula' });
    const recorder = createPlaybackRecorder({ filePath: file, source });
    recorder.begin(request).opened(true);
    vi.advanceTimersByTime(1000);
    expect(read()).toContain('sample file-format=hls media-title=_');
  });

  it('stops asking at the end', () => {
    const source = fakeSource();
    const recorder = createPlaybackRecorder({ filePath: file, source });
    recorder.begin(request).opened(true);
    recorder.end();
    const samples = source.sample.mock.calls.length;
    vi.advanceTimersByTime(5000);
    expect(source.sample.mock.calls.length).toBe(samples);
    expect(read()).toContain('=== end');
  });

  it('keeps one previous file when the log grows too large', () => {
    const source = fakeSource();
    const recorder = createPlaybackRecorder({ filePath: file, source, maxBytes: 200 });
    recorder.begin(request);
    for (let i = 0; i < 10; i++) {
      source.pending.push(`error ${i} ${'timeout '.repeat(10)}`);
      vi.advanceTimersByTime(1000);
    }
    recorder.end();
    expect(existsSync(join(dir, 'logs', 'playback.old.log'))).toBe(true);
    expect(read().length).toBeLessThan(600);
  });

  it('never breaks playback when the log cannot be written or read', () => {
    writeFileSync(join(dir, 'logs'), 'a file where the folder should be');
    const source = fakeSource();
    source.readLog.mockImplementation(() => {
      throw new Error('native failure');
    });
    const recorder = createPlaybackRecorder({ filePath: file, source });
    expect(() => {
      recorder.begin(request).opened(true);
      vi.advanceTimersByTime(2000);
      recorder.end();
    }).not.toThrow();
  });
});

describe('engine diagnostics', () => {
  it('reads the native log and the status properties', () => {
    const engine = createLibmpvEngine({
      loadLibrary: () => true,
      play: () => true,
      stop: () => undefined,
      drainLog: () => ['cplayer v: hello'],
      getProperty: (name) => (name === 'time-pos' ? '1.5' : undefined),
    });
    expect(engine.readLog()).toEqual(['cplayer v: hello']);
    expect(engine.sample()).toEqual({ 'time-pos': '1.5' });
  });
});

describe('player IPC and the log', () => {
  it('records from play to stop and prints no address to the console', async () => {
    const handlers = new Map<string, (event: unknown, input: unknown) => Promise<unknown>>();
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    const source = fakeSource();
    registerPlayerHandlers(
      { handle: (channel: string, fn: never) => handlers.set(channel, fn) } as unknown as IpcMain,
      {
        db: {
          prepare: () => ({ get: () => ({ id: 9, name: 'Canal', url, http_headers: '{}' }) }),
        } as never,
        libmpvEngine: {
          ...source,
          play: async () => ({ ok: true, engine: 'libmpv' }),
          stop: async () => undefined,
        } as never,
        playbackLogPath: file,
      },
    );

    await handlers.get('player:play')!({}, { type: 'live', id: 9 });
    vi.advanceTimersByTime(1000);
    await handlers.get('player:stop')!({}, {});

    const text = read();
    expect(text).toContain('=== play type=live id=9');
    expect(text).toContain('open ok=true');
    expect(text).toContain('sample time-pos=0');
    expect(text).toContain('=== end');
    expect(text).not.toContain('Canal');
    expect(JSON.stringify(info.mock.calls)).not.toContain('Pa55word');
    info.mockRestore();
  });
});

describe('native log source', () => {
  const addon = readFileSync(join(__dirname, '../../../native/lux-libmpv/src/addon.cc'), 'utf8');

  it('hands the mpv messages to the app instead of printing them', () => {
    expect(addon).toContain('InstanceMethod("drainLog"');
    expect(addon).toContain('request_log_messages(ctx_, "v")');
    expect(addon).toContain('"terminal", "no"');
    expect(addon).toContain('"display-tags", ""');
    expect(addon).not.toMatch(/"terminal", "yes"|msg-level/);
  });

  it('never prints the address or the headers', () => {
    const prints = addon.match(/std::fprintf\([^;]*;/g) ?? [];
    for (const print of prints) expect(print).not.toMatch(/url|joined/);
  });
});
