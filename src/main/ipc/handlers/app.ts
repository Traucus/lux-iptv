import type { IpcMain } from 'electron';
import { OpenTrailerInputSchema } from '../../../shared/schemas/tmdb.js';
import type { IpcResult } from '../../../shared/types/ipc.js';

export type AppHandlerDeps = {
  /** shell.openExternal in production. */
  openExternal: (url: string) => Promise<void>;
};

/** Only a YouTube watch URL built from a validated 11-character video id is ever opened. */
export function trailerUrl(key: string): string {
  return `https://www.youtube.com/watch?v=${key}`;
}

export function registerAppHandlers(ipcMain: IpcMain, deps: AppHandlerDeps): void {
  ipcMain.handle('app:openTrailer', async (_event, input: unknown): Promise<IpcResult<true>> => {
    const result = OpenTrailerInputSchema.safeParse(input);
    if (!result.success) {
      return { error: { code: 'INVALID_INPUT', message: 'Invalid input', details: result.error.issues } };
    }
    try {
      await deps.openExternal(trailerUrl(result.data.key));
      return { data: true };
    } catch (err) {
      return { error: { code: 'INTERNAL', message: err instanceof Error ? err.message : 'Unknown error' } };
    }
  });
}
