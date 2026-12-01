import type { BrowserWindow, IpcMain } from 'electron';
import type { IpcResult } from '../../../shared/types/ipc.js';
import {
  PlayerSeekInputSchema,
  PlayerSetAspectInputSchema,
  PlayerSetAudioTrackInputSchema,
  PlayerSetFullScreenInputSchema,
  PlayerSetPausedInputSchema,
  PlayerSetSubtitleTrackInputSchema,
  PlayerSetSurfaceInputSchema,
} from '../../../shared/schemas/player.js';
import { isExternalSubtitleFile } from '../../../shared/player-chrome.js';
import type { LibmpvEngine } from '../../player/libmpv-engine.js';

/**
 * Controls of the running playback: surface, tracks, picture, subtitles,
 * position and window. None of them reads the catalog.
 */
export interface PlayerControlDeps {
  engine: LibmpvEngine;
  mainWindow?: BrowserWindow;
  /** Native file dialog. Resolves to `null` when the person cancels it. */
  pickSubtitleFile?: () => Promise<string | null>;
}

export function invalidInput(details: unknown): IpcResult<never> {
  return { error: { code: 'INVALID_INPUT', message: 'Invalid input', details } };
}

function applied(ok: boolean, message: string): IpcResult<true> {
  return ok ? { data: true } : { error: { code: 'INTERNAL', message } };
}

export function registerPlayerControlHandlers(ipcMain: IpcMain, deps: PlayerControlDeps): void {
  const { engine } = deps;

  ipcMain.handle('player:setPaused', async (_event, input: unknown) => {
    const parsed = PlayerSetPausedInputSchema.safeParse(input);
    if (!parsed.success) return invalidInput(parsed.error.issues);
    engine.setPaused(parsed.data.paused);
    return { data: { paused: parsed.data.paused } };
  });

  ipcMain.handle('player:setSurface', async (_event, input: unknown) => {
    const parsed = PlayerSetSurfaceInputSchema.safeParse(input);
    if (!parsed.success) return invalidInput(parsed.error.issues);
    engine.setSurface(parsed.data);
    return { data: true };
  });

  ipcMain.handle('player:getTracks', async () => ({ data: engine.getTracks() }));

  ipcMain.handle('player:setAudioTrack', async (_event, input: unknown) => {
    const parsed = PlayerSetAudioTrackInputSchema.safeParse(input);
    if (!parsed.success) return invalidInput(parsed.error.issues);
    return applied(engine.setAudioTrack(parsed.data.aid), 'Audio track was rejected');
  });

  ipcMain.handle('player:setSubtitleTrack', async (_event, input: unknown) => {
    const parsed = PlayerSetSubtitleTrackInputSchema.safeParse(input);
    if (!parsed.success) return invalidInput(parsed.error.issues);
    return applied(engine.setSubtitleTrack(parsed.data.sid), 'Subtitle track was rejected');
  });

  ipcMain.handle('player:setAspect', async (_event, input: unknown) => {
    const parsed = PlayerSetAspectInputSchema.safeParse(input);
    if (!parsed.success) return invalidInput(parsed.error.issues);
    return applied(engine.setAspect(parsed.data.mode), 'Picture size was rejected');
  });

  // The renderer never sends a path: only the file the person picks reaches libmpv.
  ipcMain.handle('player:pickSubtitle', async () => {
    const path = (await deps.pickSubtitleFile?.()) ?? null;
    if (path === null) return { data: null };
    if (!isExternalSubtitleFile(path)) return invalidInput('expected an .srt or .ass file');
    if (!engine.addSubtitle(path)) {
      return { error: { code: 'INTERNAL', message: 'libmpv could not load the subtitle file' } };
    }
    return { data: { name: path.replace(/^.*[/\\]/, '') } };
  });

  ipcMain.handle('player:seek', async (_event, input: unknown) => {
    const parsed = PlayerSeekInputSchema.safeParse(input);
    if (!parsed.success) return invalidInput(parsed.error.issues);
    engine.seek(parsed.data.time);
    return { data: true };
  });

  ipcMain.handle('player:getStatus', async () => ({
    data: { ...engine.getStatus(), fullscreen: deps.mainWindow?.isFullScreen() ?? false },
  }));

  ipcMain.handle('player:getStats', async () => ({ data: engine.getStats() }));

  ipcMain.handle('player:setFullScreen', async (_event, input: unknown) => {
    const parsed = PlayerSetFullScreenInputSchema.safeParse(input);
    if (!parsed.success) return invalidInput(parsed.error.issues);
    deps.mainWindow?.setFullScreen(parsed.data.fullscreen);
    return { data: { fullscreen: parsed.data.fullscreen } };
  });
}
