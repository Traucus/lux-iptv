import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import type { IpcMain } from 'electron';
import { initSqlJsModule, type SqlJsCompatDb } from '../../../../src/main/db/sqljs-adapter';
import type { LibraryDb } from '../../../../src/main/db/library';
import { registerTmdbHandlers } from '../../../../src/main/ipc/handlers/tmdb';
import type { TmdbKeyVault } from '../../../../src/main/services/tmdb-key';
import type { FetchLike } from '../../../../src/main/services/tmdb/client';
import { SEASON_TTL_MS } from '../../../../src/main/services/tmdb/season';
import { TmdbService } from '../../../../src/main/services/tmdb/service';
import type { IpcResult, TmdbSeasonDetails } from '../../../../src/shared/types/ipc';
import { fakeClock, idle, memoryLibrary, migratedCatalog, searchBody } from './helpers';

type Handler = (event: unknown, input?: unknown) => Promise<unknown>;
type Answer = { status: number; body: unknown };

const DARK = {
  tmdbId: 70523,
  title: 'Dark',
  overview: 'o',
  posterPath: null,
  backdropPath: null,
  voteAverage: 8.4,
  releaseYear: 2017,
  genreIds: [18],
};

const SEASON_1 = { name: 'Temporada 1', episodes: [{ episode_number: 1, name: 'Secretos' }] };

const vault: TmdbKeyVault = {
  setTmdbKey: async () => ({ valid: true }),
  hasTmdbKey: () => true,
  getTmdbKeyPlain: async () => 'k',
  clearTmdbKey: async () => undefined,
};

describe('tmdb:season fallbacks', () => {
  let clock: ReturnType<typeof fakeClock>;
  let db: SqlJsCompatDb;
  let library: LibraryDb;
  let service: TmdbService;
  let hasKey: boolean;
  let handlers: Record<string, Handler>;
  let darkId: number;
  let lostId: number;
  /** Answer for /season/ requests; a promise lets a test hold the request open. */
  let seasonAnswer: () => Promise<Answer>;
  let calls: URL[];

  const season = async (seriesId: number, n = 1) =>
    (await handlers['tmdb:season']?.({}, { seriesId, season: n })) as IpcResult<TmdbSeasonDetails>;
  const seasonCalls = () => calls.filter((u) => u.pathname.includes('/season/'));

  beforeAll(async () => {
    await initSqlJsModule();
  });

  beforeEach(() => {
    hasKey = true;
    calls = [];
    seasonAnswer = async () => ({ status: 200, body: SEASON_1 });
    clock = fakeClock();
    const fetchImpl: FetchLike = async (raw) => {
      const url = new URL(raw);
      calls.push(url);
      const answer = url.pathname.includes('/season/') ? await seasonAnswer() : { status: 200, ...searchBody([]) };
      return {
        ok: answer.status >= 200 && answer.status < 300,
        status: answer.status,
        headers: { get: () => null },
        json: async () => answer.body,
      };
    };
    db = migratedCatalog();
    db.exec(`
      INSERT INTO series (name, url, group_title, year, provider_added_at, added_at) VALUES
        ('Dark - S01E01 - Secretos', 's1', 'Series', 2017, 1, 1), ('Lost - S01E01', 's2', 'Series', 2004, 2, 1);`);
    darkId = Number(db.prepare("SELECT id FROM series WHERE url = 's1'").get()?.id);
    lostId = Number(db.prepare("SELECT id FROM series WHERE url = 's2'").get()?.id);
    library = memoryLibrary();
    service = new TmdbService({
      library,
      catalogDb: db,
      keySource: { hasTmdbKey: () => hasKey, getTmdbKeyPlain: async () => 'k' },
      fetchImpl,
      clock,
      backgroundDelayMs: 0,
      ensureTimeoutMs: 30,
    });
    service.cache.putMatch('series', 'Dark', DARK);
    handlers = {};
    const ipc = { handle: (channel: string, fn: Handler) => void (handlers[channel] = fn) } as unknown as IpcMain;
    registerTmdbHandlers(ipc, vault, { db, service, people: service, seasons: service });
  });

  it('after the key is cleared, a stored season is served (fresh or stale); AUTH_FAILED only without one', async () => {
    expect((await season(darkId)).data?.status).toBe('enriched');
    hasKey = false;
    service.onKeyChanged();
    const before = calls.length;
    expect((await season(darkId)).data).toMatchObject({ status: 'enriched', name: 'Temporada 1' });
    clock.advance(SEASON_TTL_MS + 1);
    expect((await season(darkId)).data).toMatchObject({ status: 'enriched', name: 'Temporada 1' });
    expect((await season(darkId, 2)).error).toMatchObject({ code: 'AUTH_FAILED', details: { reason: 'no_key' } });
    expect(calls.length).toBe(before);
  });

  it('after a 401, a stored season is still served, fresh or stale; AUTH_FAILED only without one', async () => {
    await season(darkId);
    clock.advance(SEASON_TTL_MS + 1);
    seasonAnswer = async () => ({ status: 401, body: {} });
    // The refetch gets 401: the stale copy is served instead of AUTH_FAILED.
    expect((await season(darkId)).data).toMatchObject({ status: 'enriched', name: 'Temporada 1' });
    expect(service.authState()).toBe('rejected');
    expect((await season(darkId)).data).toMatchObject({ status: 'enriched', name: 'Temporada 1' });
    expect((await season(darkId, 2)).error).toMatchObject({ code: 'AUTH_FAILED', details: { reason: 'key_rejected' } });
    expect(seasonCalls()).toHaveLength(2);
  });

  it('a fetch still running when the wait ends is "pending"; the late answer is served next time', async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (release = resolve));
    seasonAnswer = async () => {
      await gate;
      return { status: 200, body: SEASON_1 };
    };
    expect((await season(darkId)).data).toMatchObject({ status: 'pending', seasonNumber: 1, episodes: [] });
    // A second ask while it still runs joins the same job: still pending, no new request.
    expect((await season(darkId)).data?.status).toBe('pending');
    expect(seasonCalls()).toHaveLength(1);
    release();
    await idle(service);
    expect((await season(darkId)).data).toMatchObject({ status: 'enriched', name: 'Temporada 1' });
    expect(seasonCalls()).toHaveLength(1);
  });

  it('a real failure that ended is still "error", not "pending"', async () => {
    seasonAnswer = async () => ({ status: 503, body: {} });
    expect((await season(darkId)).data?.status).toBe('error');
  });

  it('a season of an unmatched series starts the match with the provider year, like tmdb:details', async () => {
    expect((await season(lostId)).data?.status).toBe('pending');
    await idle(service);
    const search = calls.find((u) => u.pathname === '/3/search/tv');
    expect(search?.searchParams.get('query')).toBe('Lost');
    expect(search?.searchParams.get('first_air_date_year')).toBe('2004');
  });
});
