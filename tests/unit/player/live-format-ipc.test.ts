import { describe, it, expect, vi } from 'vitest';
import type { IpcMain } from 'electron';
import { registerPlayerHandlers } from '../../../src/main/ipc/handlers/player';
import {
  createLibmpvEngine,
  type LibmpvEngine,
  type LibmpvPlayRequest,
  type LibmpvPlayResult,
} from '../../../src/main/player/libmpv-engine';
import { createForwardingBinding } from '../../../src/main/player/libmpv-binding';
import type { SqlJsCompatDb } from '../../../src/main/db/sqljs-adapter';

const URL = 'http://panel.example/live/user/pass/7.m3u8';

function handlersFor(play: LibmpvEngine['play']) {
  const handlers = new Map<string, (event: unknown, input: unknown) => Promise<unknown>>();
  const ipcMain = {
    handle: (channel: string, fn: (event: unknown, input: unknown) => Promise<unknown>) =>
      handlers.set(channel, fn),
  } as unknown as IpcMain;
  const row = { id: 7, name: 'Canal', url: URL, http_headers: null, media_format: 'hls' };
  const db = { prepare: () => ({ get: () => row }) } as unknown as SqlJsCompatDb;
  const engine = { play, stop: async () => undefined } as unknown as LibmpvEngine;
  registerPlayerHandlers(ipcMain, { db, libmpvEngine: engine });
  return (channel: string, input: unknown) => handlers.get(channel)!({}, input);
}

const failed: LibmpvPlayResult = {
  ok: false,
  error: { code: 'INTERNAL', details: { kind: 'libmpv-open-failed' } },
};

describe('player:play live format', () => {
  it('passes the choice to the opener and returns the format that opened', async () => {
    const play = vi.fn(async (): Promise<LibmpvPlayResult> => ({ ok: true, engine: 'libmpv' }));
    const invoke = handlersFor(play);
    await expect(invoke('player:play', { type: 'live', id: 7, streamFormat: 'hls' })).resolves.toEqual({
      data: { engine: 'libmpv', streamFormat: 'hls' },
    });
    await invoke('player:play', { type: 'live', id: 7, workedFormat: 'hls' });
    expect(play).toHaveBeenLastCalledWith(expect.objectContaining({ url: URL }));
  });

  it('does not fall back once player:stop arrived', async () => {
    let finish: (result: LibmpvPlayResult) => void = () => undefined;
    const play = vi.fn(
      (_request: LibmpvPlayRequest) =>
        new Promise<LibmpvPlayResult>((resolve) => (finish = resolve)),
    );
    const invoke = handlersFor(play);
    const pending = invoke('player:play', { type: 'live', id: 7 });
    await invoke('player:stop', {});
    finish(failed);
    await pending;
    expect(play).toHaveBeenCalledTimes(1);
  });

  it('hands the short open wait to the addon', async () => {
    const session = { play: vi.fn(() => true), stop: () => undefined };
    const engine = createLibmpvEngine({
      ...createForwardingBinding(() => session),
      loadLibrary: () => true,
    });
    await engine.play({ url: URL, httpHeaders: {}, openTimeoutSec: 10 });
    expect(session.play).toHaveBeenLastCalledWith(URL, {}, undefined, 10);
    await engine.play({ url: URL, httpHeaders: {} });
    expect(session.play).toHaveBeenLastCalledWith(URL, {}, undefined);
  });
});
