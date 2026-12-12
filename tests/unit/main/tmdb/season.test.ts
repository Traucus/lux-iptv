import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import type { IpcMain } from 'electron';
import { initSqlJsModule, type SqlJsCompatDb } from '../../../../src/main/db/sqljs-adapter';
import type { LibraryDb } from '../../../../src/main/db/library';
import { registerTmdbHandlers } from '../../../../src/main/ipc/handlers/tmdb';
import type { TmdbKeyVault } from '../../../../src/main/services/tmdb-key';
import { episodeName, mapSeasonResponse, parseStoredSeason, SEASON_TTL_MS } from '../../../../src/main/services/tmdb/season';
import type { TmdbService } from '../../../../src/main/services/tmdb/service';
import type { IpcResult, TmdbSeasonDetails } from '../../../../src/shared/types/ipc';
import { fakeClock, fakeFetch, makeService, migratedCatalog, type FakeFetch, type FakeResponse } from './helpers';

type Handler = (event: unknown, input?: unknown) => Promise<unknown>;

const DAY_MS = 24 * 60 * 60 * 1000;

const DARK = {
  tmdbId: 70523,
  title: 'Dark',
  overview: 'o',
  posterPath: '/dark.jpg',
  backdropPath: null,
  voteAverage: 8.4,
  releaseYear: 2017,
  genreIds: [18],
};

const SEASON_1 = {
  name: 'Temporada 1',
  overview: '  Un niño desaparece.  ',
  poster_path: '/s1.jpg',
  air_date: '2017-12-01',
  season_number: 1,
  episodes: [
    { episode_number: 2, name: 'Mentiras', overview: 'o2', still_path: '/e2.jpg', runtime: 44 },
    { episode_number: 1, name: 'Secretos', overview: '', still_path: null, runtime: 51 },
    { episode_number: 3, name: 'Episodio 3', overview: null, still_path: '/e3.jpg', runtime: 0 },
    { name: 'sin número' },
  ],
  credits: { cast: [{ id: 1, name: 'Louis Hofmann', character: 'Jonas', profile_path: '/lh.jpg', order: 0 }, { name: '' }] },
};

const vault: TmdbKeyVault = {
  setTmdbKey: async () => ({ valid: true }),
  hasTmdbKey: () => true,
  getTmdbKeyPlain: async () => 'k',
  clearTmdbKey: async () => undefined,
};

describe('tmdb:season', () => {
  let answer: FakeResponse;
  let fetch: FakeFetch;
  let clock: ReturnType<typeof fakeClock>;
  let db: SqlJsCompatDb;
  let library: LibraryDb;
  let service: TmdbService;
  let hasKey: boolean;
  let handlers: Record<string, Handler>;
  let darkId: number;
  let lostId: number;

  const season = async (seriesId: unknown, n: unknown = 1) =>
    (await handlers['tmdb:season']?.({}, { seriesId, season: n })) as IpcResult<TmdbSeasonDetails>;
  const seasonCalls = () => fetch.calls.filter((c) => c.url.pathname.includes('/season/'));
  const stored = () => library.db.prepare('SELECT payload, fetched_at FROM tmdb_season_cache').get();

  beforeAll(async () => {
    await initSqlJsModule();
  });

  beforeEach(() => {
    answer = { body: SEASON_1 };
    hasKey = true;
    clock = fakeClock();
    fetch = fakeFetch((url) => (url.pathname.startsWith('/3/search/') ? { body: { results: [] } } : answer), clock);
    db = migratedCatalog();
    db.exec(`
      INSERT INTO series (name, url, group_title, provider_added_at, added_at) VALUES
        ('Dark - S01E01 - Secretos', 's1', 'Series', 1, 1), ('Lost - S01E01', 's2', 'Series', 2, 1);`);
    darkId = Number(db.prepare("SELECT id FROM series WHERE url = 's1'").get()?.id);
    lostId = Number(db.prepare("SELECT id FROM series WHERE url = 's2'").get()?.id);
    ({ service, library } = makeService({ fetch, clock, catalogDb: db, hasKey: () => hasKey }));
    service.cache.putMatch('series', 'Dark', DARK);
    handlers = {};
    const ipc = { handle: (channel: string, fn: Handler) => void (handlers[channel] = fn) } as unknown as IpcMain;
    registerTmdbHandlers(ipc, vault, { db, service, people: service, seasons: service });
  });

  it('fetches the season in es-MX with credits and maps episodes, generic names and cast', async () => {
    const result = await season(darkId);
    expect(result.error).toBeUndefined();
    const [call] = seasonCalls();
    expect(call?.url.pathname).toBe('/3/tv/70523/season/1');
    expect(call?.url.searchParams.get('language')).toBe('es-MX');
    expect(call?.url.searchParams.get('append_to_response')).toBe('credits');
    expect(result.data).toEqual({
      status: 'enriched',
      seasonNumber: 1,
      name: 'Temporada 1',
      overview: 'Un niño desaparece.',
      posterUrl: 'https://image.tmdb.org/t/p/w342/s1.jpg',
      airYear: 2017,
      cast: [{ id: 1, name: 'Louis Hofmann', character: 'Jonas', profileUrl: 'https://image.tmdb.org/t/p/w185/lh.jpg' }],
      episodes: [
        { episodeNumber: 1, name: 'Secretos', overview: null, stillUrl: null, runtime: 51 },
        { episodeNumber: 2, name: 'Mentiras', overview: 'o2', stillUrl: 'https://image.tmdb.org/t/p/w300/e2.jpg', runtime: 44 },
        { episodeNumber: 3, name: null, overview: null, stillUrl: 'https://image.tmdb.org/t/p/w300/e3.jpg', runtime: null },
      ],
    });
  });

  it('serves a season stored 3 days ago without calling TMDB; refetches after 7 days', async () => {
    await season(darkId);
    clock.advance(3 * DAY_MS);
    expect((await season(darkId)).data?.episodes).toHaveLength(3);
    expect(seasonCalls()).toHaveLength(1);
    clock.advance(SEASON_TTL_MS);
    await season(darkId);
    expect(seasonCalls()).toHaveLength(2);
  });

  it('a network error, 5xx or malformed answer keeps and serves the stored season', async () => {
    await season(darkId);
    const before = stored();
    clock.advance(SEASON_TTL_MS + DAY_MS);
    for (const failure of [new Error('offline'), { status: 503 }, { body: { name: 'x' } }] as FakeResponse[]) {
      answer = failure;
      const result = await season(darkId);
      expect(result.data?.status).toBe('enriched');
      expect(result.data?.episodes).toHaveLength(3);
    }
    expect(seasonCalls()).toHaveLength(4);
    expect(stored()).toEqual(before);
  });

  it('without a stored season: network error is status "error", 404 is "not_found"', async () => {
    answer = new Error('offline');
    expect((await season(darkId)).data).toMatchObject({ status: 'error', seasonNumber: 1, episodes: [], cast: [] });
    answer = { status: 404 };
    expect((await season(darkId, 9)).data).toMatchObject({ status: 'not_found', seasonNumber: 9, episodes: [] });
    expect(library.db.prepare('SELECT COUNT(*) AS n FROM tmdb_season_cache').get()?.n).toBe(0);
  });

  it('a series not matched gives empty data with its status, no error and no season request', async () => {
    const pending = await season(lostId);
    expect(pending.error).toBeUndefined();
    expect(pending.data).toMatchObject({ status: 'pending', episodes: [] });
    service.cache.putNotFound('series', 'Lost');
    expect((await season(lostId)).data).toMatchObject({ status: 'not_found', episodes: [] });
    expect(seasonCalls()).toHaveLength(0);
  });

  it('a 401 is AUTH_FAILED (key_rejected); without a key AUTH_FAILED (no_key) and no request', async () => {
    answer = { status: 401 };
    expect((await season(darkId)).error).toMatchObject({ code: 'AUTH_FAILED', details: { reason: 'key_rejected' } });
    expect((await season(darkId, 2)).error).toMatchObject({ code: 'AUTH_FAILED', details: { reason: 'key_rejected' } });
    expect(seasonCalls()).toHaveLength(1);

    hasKey = false;
    service.onKeyChanged();
    const calls = fetch.calls.length;
    expect((await season(darkId)).error).toMatchObject({ code: 'AUTH_FAILED', details: { reason: 'no_key' } });
    expect(fetch.calls.length).toBe(calls);
  });

  it('rejects invalid input and unknown series; without the service it is empty', async () => {
    for (const [id, n] of [[0, 1], [darkId, -1], [darkId, 1.5], ['x', 1]] as const) {
      expect((await season(id, n)).error?.code).toBe('INVALID_INPUT');
    }
    expect((await season(99999)).error?.code).toBe('NOT_FOUND');
    const bare: Record<string, Handler> = {};
    const ipc = { handle: (channel: string, fn: Handler) => void (bare[channel] = fn) } as unknown as IpcMain;
    registerTmdbHandlers(ipc, vault, { db });
    expect(await bare['tmdb:season']?.({}, { seriesId: darkId, season: 2 })).toMatchObject({
      data: { status: 'not_found', seasonNumber: 2, episodes: [] },
    });
  });

  it('generic names and defensive parsing', () => {
    for (const generic of ['Episodio 3', 'episode 12', 'Capítulo 4', 'Cap. 7', 'cap 2', '  ']) {
      expect(episodeName(generic)).toBeNull();
    }
    expect(episodeName('Episodio 3: El regreso')).toBe('Episodio 3: El regreso');
    expect(mapSeasonResponse(0, {})).toEqual({
      seasonNumber: 0,
      name: null,
      overview: null,
      posterUrl: null,
      airYear: null,
      cast: [],
      episodes: [],
    });
    expect(parseStoredSeason('not json')).toBeNull();
    expect(parseStoredSeason('{"seasonNumber":1}')).toBeNull();
    expect(parseStoredSeason(5)).toBeNull();
    expect(parseStoredSeason('{"seasonNumber":1,"episodes":[]}')).toMatchObject({ name: null, cast: [] });
  });
});
