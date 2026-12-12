import type { IpcMain } from 'electron';
import {
  TmdbDetailsInputSchema,
  TmdbKeyInputSchema,
  TmdbPersonTitlesInputSchema,
  TmdbSeasonInputSchema,
} from '../../../shared/schemas/tmdb.js';
import type { IpcResult, TmdbDetails, TmdbPersonTitlesOutput, TmdbSeasonDetails } from '../../../shared/types/ipc.js';
import type { SqlJsCompatDb } from '../../db/sqljs-adapter.js';
import type { TmdbKeyVault } from '../../services/tmdb-key.js';
import { emptyDetails } from '../../services/tmdb/details.js';
import { tmdbImageUrl } from '../../services/tmdb/genres.js';
import type { PersonCreditsResult } from '../../services/tmdb/person.js';
import { emptySeason, type SeasonResult } from '../../services/tmdb/season.js';
import { tableForType } from './catalog/mappers.js';
import { titlesForCacheNames } from './catalog/related.js';
import type { CatalogEnricher } from './catalog/types.js';

function invalidInput(details: unknown): IpcResult<never> {
  return { error: { code: 'INVALID_INPUT', message: 'Invalid input', details } };
}

/** The slice of the TMDB service these handlers use. */
export interface TmdbDetailsSource {
  details(type: 'movie' | 'series', catalogName: string, providerYear: number | null): Promise<TmdbDetails>;
  onKeyChanged(): void;
}

/** The slice of the TMDB service `tmdb:personTitles` uses. */
export interface TmdbPeopleSource extends CatalogEnricher {
  personCredits(personId: number): Promise<PersonCreditsResult>;
  namesForTmdbIds(type: 'movie' | 'series', tmdbIds: readonly number[]): Set<string>;
}

/** The slice of the TMDB service `tmdb:season` uses. */
export interface TmdbSeasonSource {
  season(catalogName: string, seasonNumber: number, providerYear: number | null): Promise<SeasonResult>;
}

export type TmdbHandlerDeps = {
  /** Catalog DB, to resolve `tmdb:details({ type, id })` and `tmdb:season({ seriesId })` to a name. */
  db?: SqlJsCompatDb;
  service?: TmdbDetailsSource;
  people?: TmdbPeopleSource;
  seasons?: TmdbSeasonSource;
};

type PersonFailure = Extract<PersonCreditsResult, { ok: false }>['reason'];

/**
 * Error codes of `tmdb:personTitles` and `tmdb:season`. No key and a
 * rejected key are both AUTH_FAILED; `details.reason` tells them apart for
 * the screen.
 */
function personError(reason: PersonFailure): IpcResult<never> {
  switch (reason) {
    case 'no_key':
      return { error: { code: 'AUTH_FAILED', message: 'No TMDB API key', details: { reason } } };
    case 'key_rejected':
      return { error: { code: 'AUTH_FAILED', message: 'TMDB rejected the API key (401)', details: { reason } } };
    case 'not_found':
      return { error: { code: 'NOT_FOUND', message: 'TMDB person not found' } };
    case 'unavailable':
      return { error: { code: 'NETWORK', message: 'TMDB is not reachable' } };
  }
}

async function personTitles(
  db: SqlJsCompatDb,
  people: TmdbPeopleSource,
  personId: number,
): Promise<IpcResult<TmdbPersonTitlesOutput>> {
  const credits = await people.personCredits(personId);
  if (!credits.ok) return personError(credits.reason);
  const { person } = credits;
  const idsOf = (mediaType: 'movie' | 'tv') =>
    person.credits.filter((c) => c.mediaType === mediaType).map((c) => c.id);
  const deps = { db, enricher: people };
  const items = [
    ...titlesForCacheNames(deps, 'movie', people.namesForTmdbIds('movie', idsOf('movie'))),
    ...titlesForCacheNames(deps, 'series', people.namesForTmdbIds('series', idsOf('tv'))),
  ].sort((a, b) => (b.year ?? 0) - (a.year ?? 0)); // newest first, unknown year last
  return {
    data: { personId, name: person.name, profileUrl: tmdbImageUrl(person.profilePath, 'w185'), items },
  };
}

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

  ipcMain.handle('tmdb:season', async (_event, input: unknown): Promise<IpcResult<TmdbSeasonDetails>> => {
    const result = TmdbSeasonInputSchema.safeParse(input);
    if (!result.success) return invalidInput(result.error.issues);
    const { seriesId, season } = result.data;
    const row = deps.db?.prepare(`SELECT name, year FROM ${tableForType('series')} WHERE id = ?`).get(seriesId);
    if (!row) return { error: { code: 'NOT_FOUND', message: `series id ${seriesId} not found` } };
    if (!deps.seasons) return { data: emptySeason('not_found', season) };
    try {
      const year = typeof row.year === 'number' ? row.year : null;
      const res = await deps.seasons.season(String(row.name ?? ''), season, year);
      return res.ok ? { data: res.season } : personError(res.reason);
    } catch (err) {
      return { error: { code: 'INTERNAL', message: err instanceof Error ? err.message : 'Unknown error' } };
    }
  });

  ipcMain.handle(
    'tmdb:personTitles',
    async (_event, input: unknown): Promise<IpcResult<TmdbPersonTitlesOutput>> => {
      const result = TmdbPersonTitlesInputSchema.safeParse(input);
      if (!result.success) return invalidInput(result.error.issues);
      if (!deps.db || !deps.people) return personError('no_key');
      try {
        return await personTitles(deps.db, deps.people, result.data.personId);
      } catch (err) {
        return { error: { code: 'INTERNAL', message: err instanceof Error ? err.message : 'Unknown error' } };
      }
    },
  );
}
