import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import type { IpcMain } from 'electron';
import { initSqlJsModule, type SqlJsCompatDb } from '../../../../src/main/db/sqljs-adapter';
import type { LibraryDb } from '../../../../src/main/db/library';
import { registerTmdbHandlers } from '../../../../src/main/ipc/handlers/tmdb';
import type { TmdbKeyVault } from '../../../../src/main/services/tmdb-key';
import { mapPersonResponse, PERSON_TTL_MS, parseStoredPerson } from '../../../../src/main/services/tmdb/person';
import type { TmdbService } from '../../../../src/main/services/tmdb/service';
import type { IpcResult, TmdbPersonTitlesOutput } from '../../../../src/shared/types/ipc';
import { fakeClock, fakeFetch, makeService, migratedCatalog, type FakeFetch, type FakeResponse } from './helpers';

type Handler = (event: unknown, input?: unknown) => Promise<unknown>;

const DAY_MS = 24 * 60 * 60 * 1000;

const summary = (tmdbId: number, releaseYear: number) => ({
  tmdbId,
  title: 't',
  overview: 'o',
  posterPath: '/p.jpg',
  backdropPath: null,
  voteAverage: 5,
  releaseYear,
  genreIds: [18],
});

const PERSON = {
  id: 2888,
  name: 'Will Smith',
  profile_path: '/will.jpg',
  combined_credits: {
    cast: [
      { id: 1, media_type: 'movie', character: 'Roy' },
      { id: 1, media_type: 'movie', character: 'Roy (voz)' },
      { id: 10, media_type: 'tv', character: 'Narrador' },
      { id: 99, media_type: 'movie', character: 'No está en la lista' },
      { id: 7, media_type: 'person' },
    ],
    crew: [{ id: 3, media_type: 'movie', job: 'Director' }],
  },
};

const vault: TmdbKeyVault = {
  setTmdbKey: async () => ({ valid: true }),
  hasTmdbKey: () => true,
  getTmdbKeyPlain: async () => 'k',
  clearTmdbKey: async () => undefined,
};

describe('tmdb:personTitles', () => {
  let answer: FakeResponse;
  let fetch: FakeFetch;
  let clock: ReturnType<typeof fakeClock>;
  let db: SqlJsCompatDb;
  let library: LibraryDb;
  let service: TmdbService;
  let hasKey: boolean;
  let handlers: Record<string, Handler>;

  const personTitles = async (personId: unknown = 2888) =>
    (await handlers['tmdb:personTitles']?.({}, { personId })) as IpcResult<TmdbPersonTitlesOutput>;
  const personCalls = () => fetch.calls.filter((c) => c.url.pathname.startsWith('/3/person/'));

  beforeAll(async () => {
    await initSqlJsModule();
  });

  beforeEach(() => {
    answer = { body: PERSON };
    hasKey = true;
    clock = fakeClock();
    fetch = fakeFetch(() => answer, clock);
    db = migratedCatalog();
    db.exec(`
      INSERT INTO vod_movies (name, url, group_title, provider_added_at, added_at) VALUES
        ('Ad Astra', 'm1', 'Cine', 1, 1), ('Ad Astra', 'm1b', 'Cine 4K', 2, 1), ('Heat', 'm3', 'Cine', 3, 1);
      INSERT INTO series (name, url, group_title, provider_added_at, added_at) VALUES
        ('Dark - S01E01 - Secretos', 's1', 'Series', 1, 1), ('Dark - S01E02 - Mentiras', 's2', 'Series', 2, 1);`);
    ({ service, library } = makeService({ fetch, clock, catalogDb: db, hasKey: () => hasKey }));
    service.cache.putMatch('movie', 'Ad Astra', summary(1, 2019));
    service.cache.putMatch('movie', 'Heat', summary(3, 1995));
    service.cache.putMatch('series', 'Dark', summary(10, 2017));
    handlers = {};
    const ipc = { handle: (channel: string, fn: Handler) => void (handlers[channel] = fn) } as unknown as IpcMain;
    registerTmdbHandlers(ipc, vault, { db, service, people: service });
  });

  it('crosses acting credits with matched catalog titles; crew-only titles are left out', async () => {
    const result = await personTitles();
    expect(result.error).toBeUndefined();
    expect(result.data).toMatchObject({
      personId: 2888,
      name: 'Will Smith',
      profileUrl: 'https://image.tmdb.org/t/p/w185/will.jpg',
    });
    // One card per title, newest first; Heat (director only) is not there.
    expect(result.data?.items.map((i) => [i.name, i.contentType, i.enrichmentStatus])).toEqual([
      ['Ad Astra', 'movie', 'enriched'],
      ['Dark', 'series', 'enriched'],
    ]);
    const [call] = personCalls();
    expect(call?.url.pathname).toBe('/3/person/2888');
    expect(call?.url.searchParams.get('append_to_response')).toBe('combined_credits');
    expect(call?.url.searchParams.get('language')).toBe('es-MX');
  });

  it('stores only name, photo and acting credits, and serves them for 7 days', async () => {
    await personTitles();
    const raw = library.db.prepare('SELECT payload FROM tmdb_person_cache WHERE person_id = 2888').get();
    expect(parseStoredPerson(raw?.payload)).toEqual({
      name: 'Will Smith',
      profilePath: '/will.jpg',
      credits: [
        { mediaType: 'movie', id: 1 },
        { mediaType: 'tv', id: 10 },
        { mediaType: 'movie', id: 99 },
      ],
    });
    clock.advance(2 * DAY_MS);
    expect((await personTitles()).data?.items).toHaveLength(2);
    expect(personCalls()).toHaveLength(1);
    clock.advance(PERSON_TTL_MS);
    await personTitles();
    expect(personCalls()).toHaveLength(2);
  });

  it('a network error or 5xx keeps and serves the stored result', async () => {
    await personTitles();
    const before = library.db.prepare('SELECT payload, fetched_at FROM tmdb_person_cache').get();
    clock.advance(PERSON_TTL_MS + DAY_MS);
    for (const failure of [new Error('offline'), { status: 503 }] as FakeResponse[]) {
      answer = failure;
      const result = await personTitles();
      expect(result.data?.name).toBe('Will Smith');
      expect(result.data?.items).toHaveLength(2);
    }
    expect(personCalls()).toHaveLength(3);
    expect(library.db.prepare('SELECT payload, fetched_at FROM tmdb_person_cache').get()).toEqual(before);
  });

  it('an answer without combined_credits is not stored: stale copy or NETWORK', async () => {
    answer = { body: { id: 2888, name: 'Will Smith', profile_path: '/will.jpg' } };
    expect((await personTitles()).error?.code).toBe('NETWORK');
    expect(library.db.prepare('SELECT COUNT(*) AS n FROM tmdb_person_cache').get()?.n).toBe(0);

    answer = { body: PERSON };
    await personTitles();
    const before = library.db.prepare('SELECT payload, fetched_at FROM tmdb_person_cache').get();
    clock.advance(PERSON_TTL_MS + DAY_MS);
    answer = { body: { id: 2888, name: 'Will Smith', combined_credits: {} } };
    const stale = await personTitles();
    expect(stale.data?.items).toHaveLength(2);
    expect(library.db.prepare('SELECT payload, fetched_at FROM tmdb_person_cache').get()).toEqual(before);
  });

  it('without a stored result a network error is NETWORK and a 404 is NOT_FOUND', async () => {
    answer = new Error('offline');
    expect((await personTitles()).error?.code).toBe('NETWORK');
    answer = { status: 404 };
    expect((await personTitles(31)).error?.code).toBe('NOT_FOUND');
  });

  it('waits out a 429 and then answers', async () => {
    let first = true;
    fetch = fakeFetch(() => {
      if (!first) return { body: PERSON };
      first = false;
      return { status: 429, headers: { 'retry-after': '3' } };
    }, clock);
    ({ service } = makeService({ fetch, clock, catalogDb: db, library }));
    const ipc = { handle: (channel: string, fn: Handler) => void (handlers[channel] = fn) } as unknown as IpcMain;
    registerTmdbHandlers(ipc, vault, { db, service, people: service });
    expect((await personTitles()).data?.name).toBe('Will Smith');
    expect(clock.sleeps).toContain(3000);
  });

  it('a 401 is AUTH_FAILED (key_rejected), also for later calls, even with a stored result', async () => {
    await personTitles();
    clock.advance(PERSON_TTL_MS + DAY_MS);
    answer = { status: 401 };
    expect((await personTitles()).error).toMatchObject({ code: 'AUTH_FAILED', details: { reason: 'key_rejected' } });
    expect((await personTitles(31)).error).toMatchObject({ code: 'AUTH_FAILED', details: { reason: 'key_rejected' } });
    expect(personCalls()).toHaveLength(2);
  });

  it('without a key it is AUTH_FAILED (no_key) and TMDB is not called', async () => {
    hasKey = false;
    expect((await personTitles()).error).toMatchObject({ code: 'AUTH_FAILED', details: { reason: 'no_key' } });
    expect(fetch.calls).toHaveLength(0);
  });

  it('rejects invalid input; without the service it reports no key', async () => {
    for (const bad of [0, -1, 1.5, 'x']) {
      expect((await personTitles(bad)).error?.code).toBe('INVALID_INPUT');
    }
    const bare: Record<string, Handler> = {};
    const ipc = { handle: (channel: string, fn: Handler) => void (bare[channel] = fn) } as unknown as IpcMain;
    registerTmdbHandlers(ipc, vault);
    expect(await bare['tmdb:personTitles']?.({}, { personId: 1 })).toMatchObject({ error: { code: 'AUTH_FAILED' } });
  });

  it('maps and parses defensively', () => {
    expect(mapPersonResponse({})).toEqual({ name: null, profilePath: null, credits: [] });
    expect(parseStoredPerson('not json')).toBeNull();
    expect(parseStoredPerson(null)).toBeNull();
    expect(parseStoredPerson('{"credits":[{"mediaType":"x","id":1},{"mediaType":"tv","id":2}]}')).toEqual({
      name: null,
      profilePath: null,
      credits: [{ mediaType: 'tv', id: 2 }],
    });
  });
});
