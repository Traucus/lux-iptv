import { describe, it, expect, vi } from 'vitest';
import type { IpcMain } from 'electron';
import { registerPlayerHandlers, type PlayerHandlerDeps } from '../../../src/main/ipc/handlers/player';
import type { LibmpvEngine } from '../../../src/main/player/libmpv-engine';

type Handler = (event: unknown, input?: unknown) => Promise<unknown>;

function register(engine: Partial<LibmpvEngine>, extra: Partial<PlayerHandlerDeps> = {}) {
  const handlers = new Map<string, Handler>();
  const ipc = {
    handle: (channel: string, fn: Handler) => handlers.set(channel, fn),
  } as unknown as IpcMain;
  registerPlayerHandlers(ipc, {
    db: {} as never,
    libmpvEngine: engine as LibmpvEngine,
    ...extra,
  });
  return (channel: string, input?: unknown) => handlers.get(channel)!({}, input);
}

const rect = { x: 0, y: 132, width: 1920, height: 816, visible: true };

describe('player:setSurface', () => {
  it('passes the rectangle to the engine', async () => {
    const setSurface = vi.fn();
    const invoke = register({ setSurface });
    await expect(invoke('player:setSurface', rect)).resolves.toEqual({ data: true });
    expect(setSurface).toHaveBeenCalledWith(rect);
  });

  it.each([
    { ...rect, width: -1 },
    { ...rect, height: 100.5 },
    { ...rect, width: 100000 },
    { visible: true },
  ])('rejects %j', async (input) => {
    const setSurface = vi.fn();
    const result = await register({ setSurface })('player:setSurface', input);
    expect(result).toMatchObject({ error: { code: 'INVALID_INPUT' } });
    expect(setSurface).not.toHaveBeenCalled();
  });
});

describe('track and aspect results', () => {
  it.each([
    ['player:setAudioTrack', { aid: 2 }, 'setAudioTrack'],
    ['player:setSubtitleTrack', { sid: -1 }, 'setSubtitleTrack'],
    ['player:setAspect', { mode: 'zoom' }, 'setAspect'],
  ] as const)('%s reports success and rejection', async (channel, input, method) => {
    const accepted = register({ [method]: vi.fn(() => true) });
    await expect(accepted(channel, input)).resolves.toEqual({ data: true });
    const rejected = register({ [method]: vi.fn(() => false) });
    await expect(rejected(channel, input)).resolves.toMatchObject({ error: { code: 'INTERNAL' } });
  });

  it('rejects an unknown aspect mode', async () => {
    const setAspect = vi.fn(() => true);
    const result = await register({ setAspect })('player:setAspect', { mode: 'stretch' });
    expect(result).toMatchObject({ error: { code: 'INVALID_INPUT' } });
    expect(setAspect).not.toHaveBeenCalled();
  });
});

describe('player:pickSubtitle', () => {
  it('loads the file chosen in the native dialog', async () => {
    const addSubtitle = vi.fn(() => true);
    const invoke = register(
      { addSubtitle },
      { pickSubtitleFile: async () => 'C:\\Películas\\Año nuevo\\subtítulo.srt' },
    );
    await expect(invoke('player:pickSubtitle')).resolves.toEqual({
      data: { name: 'subtítulo.srt' },
    });
    expect(addSubtitle).toHaveBeenCalledWith('C:\\Películas\\Año nuevo\\subtítulo.srt');
  });

  it('does nothing when the dialog is cancelled', async () => {
    const addSubtitle = vi.fn(() => true);
    const invoke = register({ addSubtitle }, { pickSubtitleFile: async () => null });
    await expect(invoke('player:pickSubtitle')).resolves.toEqual({ data: null });
    expect(addSubtitle).not.toHaveBeenCalled();
  });

  it('refuses a file that is not .srt or .ass', async () => {
    const addSubtitle = vi.fn(() => true);
    const invoke = register({ addSubtitle }, { pickSubtitleFile: async () => '/tmp/movie.exe' });
    await expect(invoke('player:pickSubtitle')).resolves.toMatchObject({
      error: { code: 'INVALID_INPUT' },
    });
    expect(addSubtitle).not.toHaveBeenCalled();
  });

  it('reports a file libmpv cannot load', async () => {
    const invoke = register(
      { addSubtitle: () => false },
      { pickSubtitleFile: async () => '/tmp/broken.srt' },
    );
    await expect(invoke('player:pickSubtitle')).resolves.toMatchObject({
      error: { code: 'INTERNAL' },
    });
  });
});

describe('player:getStatus', () => {
  const status = { currentTime: 1, duration: 2, buffered: 3 };

  it('includes the window fullscreen state', async () => {
    const mainWindow = { isFullScreen: () => true } as never;
    const invoke = register({ getStatus: () => status }, { mainWindow });
    await expect(invoke('player:getStatus')).resolves.toEqual({
      data: { ...status, fullscreen: true },
    });
  });

  it('says it is not fullscreen without a window', async () => {
    const invoke = register({ getStatus: () => status });
    await expect(invoke('player:getStatus')).resolves.toEqual({
      data: { ...status, fullscreen: false },
    });
  });
});
