import type { IpcMain } from 'electron';
import { TmdbDetailsInputSchema, TmdbKeyInputSchema } from '../../../shared/schemas/tmdb.js';
import type { IpcResult, TmdbDetails } from '../../../shared/types/ipc.js';
import type { SqlJsCompatDb } from '../../db/sqljs-adapter.js';
import type { TmdbKeyVault } from '../../services/tmdb-key.js';
import { emptyDetails } from '../../services/tmdb/details.js';
import { tableForType } from './catalog/mappers.js';

function invalidInput(details: unknown): IpcResult<never> {
  return { error: { code: 'INVALID_INPUT', message: 'Invalid input', details } };
}

/** The slice of the TMDB service these handlers use. */
export interface TmdbDetailsSource {
  details(type: 'movie' | 'series', catalogName: string, providerYear: number | null): Promise<TmdbDetails>;
  onKeyChanged(): void;
}

export type TmdbHandlerDeps = {
  /** Catalog DB, to resolve `tmdb:details({ type, id })` to a name. */
  db?: SqlJsCompatDb;
  service?: TmdbDetailsSource;
};

/**
 * TMDB key management and detail metadata. The key never leaves main: there
 * is no handler that returns it.
 */
export function registerTmdbHandlers(ipcMain: IpcMain, vault: TmdbKeyVault, deps: TmdbHandlerDeps = {}): void {
  ipcMain.handle('tmdb:setKey', async (_event, input: unknown) => {
    const result = TmdbKeyInputSchema.safeParse(input);
    if (!result.success) {
      return invalidInput(result.error);
    }

    try {
      const res = await vault.setTmdbKey(result.data.key);
      if (res.valid) deps.service?.onKeyChanged();
      return { data: res };
    } catch (err) {
      return {
        error: {
          code: 'INTERNAL',
          message: err instanceof Error ? err.message : 'Unknown error',
        },
      };
    }
  });

  ipcMain.handle('tmdb:hasKey', async () => {
    const has = vault.hasTmdbKey();
    return { data: has };
  });

  ipcMain.handle('tmdb:clearKey', async () => {
    await vault.clearTmdbKey();
    deps.service?.onKeyChanged();
    return { data: undefined };
  });

  ipcMain.handle('tmdb:details', async (_event, input: unknown): Promise<IpcResult<TmdbDetails>> => {
    const result = TmdbDetailsInputSchema.safeParse(input);
    if (!result.success) return invalidInput(result.error.issues);
    const { type, id } = result.data;
    const row = deps.db?.prepare(`SELECT name, year FROM ${tableForType(type)} WHERE id = ?`).get(id);
    if (!row) return { error: { code: 'NOT_FOUND', message: `${type} id ${id} not found` } };
    if (!deps.service) return { data: emptyDetails('not_found') };
    try {
      const year = typeof row.year === 'number' ? row.year : null;
      return { data: await deps.service.details(type, String(row.name ?? ''), year) };
    } catch (err) {
      return { error: { code: 'INTERNAL', message: err instanceof Error ? err.message : 'Unknown error' } };
    }
  });
}
