import { describe, it, expect, beforeAll } from 'vitest';
import { createSqlJsDb, initSqlJsModule } from '../../../../src/main/db/sqljs-adapter';
import {
  LIBRARY_BULK_FLUSH_DELAY_MS,
  LIBRARY_FLUSH_DELAY_MS,
  LibraryDb,
} from '../../../../src/main/db/library';
import { MATCH_TTL_MS, NOT_FOUND_TTL_MS } from '../../../../src/main/services/tmdb/cache';
import type { CatalogItem } from '../../../../src/shared/types/ipc';
import { fakeClock, fakeFetch, idle, makeService, searchBody, type FakeResponse } from './helpers';

beforeAll(async () => {
  await initSqlJsModule();
});

function movie(id: number, name: string): CatalogItem {
  return {
    id,
    name,
    url: `u${id}`,
    groupTitle: 'G',
    cover: 'http://provider/cover.jpg',
    year: null,
    contentType: 'movie',
    mediaFormat: 'unknown',
    httpHeaders: {},
    containerExtension: '',
    directSource: '',
  };
}

const AD_ASTRA = {
  id: 419704,
  title: 'Ad Astra: Hacia las estrellas',
  original_title: 'Ad Astra',
  overview: 'Un astronauta viaja.',
  poster_path: '/poster.jpg',
  backdrop_path: '/back.jpg',
  vote_average: 6.1,
  release_date: '2019-09-17',
  genre_ids: [878, 18],
};

function byTitle(map: Record<string, Array<Record<string, unknown>>>): (url: URL) => FakeResponse {
  return (url) => {
    if (url.pathname.startsWith('/3/search/')) return searchBody(map[url.searchParams.get('query') ?? ''] ?? []);
    return { status: 404 };
  };
}

describe('TmdbService', () => {
  it('returns pending, queues with visible priority, then serves the enriched item', async () => {
    const fetch = fakeFetch(byTitle({ 'Ad Astra': [AD_ASTRA], Coco: [], Zzz: [] }));
    const { service } = makeService({ fetch });
    const items = [movie(1, 'Ad Astra (2019) 4K'), movie(2, 'Coco'), movie(3, 'Zzz')];
    expect(service.enrich('movie', items).map((i) => i.enrichmentStatus)).toEqual(['pending', 'pending', 'pending']);
    await idle(service);
    const [astra, coco] = service.enrich('movie', items);
    expect(astra).toMatchObject({
      enrichmentStatus: 'enriched',
      posterUrl: 'https://image.tmdb.org/t/p/w342/poster.jpg',
      backdropUrl: 'https://image.tmdb.org/t/p/w1280/back.jpg',
      overview: 'Un astronauta viaja.',
      voteAverage: 6.1,
      genres: ['Ciencia ficción', 'Drama'],
    });
    expect(coco).toMatchObject({ enrichmentStatus: 'not_found', posterUrl: 'http://provider/cover.jpg' });
    const search = fetch.calls.find((c) => c.url.searchParams.get('query') === 'Ad Astra');
    expect(search?.url.searchParams.get('language')).toBe('es-MX');
    expect(search?.url.searchParams.get('year')).toBe('2019');
  });

  it('live channels come back not_found with no request', () => {
    const fetch = fakeFetch(() => ({ status: 500 }));
    const { service } = makeService({ fetch });
    const [item] = service.enrich('live', [{ ...movie(1, 'Canal'), contentType: 'live' }]);
    expect(item?.enrichmentStatus).toBe('not_found');
    expect(fetch.calls).toHaveLength(0);
  });

  it('without a key items are not_found and nothing is requested', () => {
    const fetch = fakeFetch(() => ({ status: 500 }));
    const { service } = makeService({ fetch, hasKey: () => false });
    expect(service.enrich('movie', [movie(1, 'Coco')])[0]?.enrichmentStatus).toBe('not_found');
    expect(fetch.calls).toHaveLength(0);
  });

  it('retries once without the year, then stores not found for 7 days', async () => {
    const clock = fakeClock();
    const fetch = fakeFetch(() => searchBody([]), clock);
    const { service } = makeService({ fetch, clock });
    await service.request('movie', 'Nada (2019)', 'visible');
    expect(fetch.calls.map((c) => c.url.searchParams.get('year'))).toEqual(['2019', null]);
    const row = service.cache.get('movie', 'Nada (2019)');
    expect(row?.status).toBe('not_found');
    expect((row?.expiresAt ?? 0) - clock.now()).toBe(NOT_FOUND_TTL_MS);
  });

  it('a match is cached for 30 days', async () => {
    const clock = fakeClock();
    const { service } = makeService({ fetch: fakeFetch(byTitle({ 'Ad Astra': [AD_ASTRA] }), clock), clock });
    await service.request('movie', 'Ad Astra', 'visible');
    const row = service.cache.get('movie', 'Ad Astra');
    expect(row?.tmdbId).toBe(419704);
    expect((row?.expiresAt ?? 0) - clock.now()).toBe(MATCH_TTL_MS);
  });

  it('falls back to es-ES and then en-US for an empty overview', async () => {
    const fetch = fakeFetch((url) => {
      if (url.pathname === '/3/search/movie') return searchBody([{ ...AD_ASTRA, overview: '' }]);
      const language = url.searchParams.get('language');
      return { body: { overview: language === 'en-US' ? 'An astronaut travels.' : '' } };
    });
    const { service } = makeService({ fetch });
    await service.request('movie', 'Ad Astra', 'visible');
    expect(service.cache.get('movie', 'Ad Astra')?.overview).toBe('An astronaut travels.');
    expect(fetch.calls.map((c) => c.url.searchParams.get('language'))).toEqual(['es-MX', 'es-ES', 'en-US']);
  });

  it('waits at least Retry-After seconds after a 429', async () => {
    const clock = fakeClock();
    let first = true;
    const fetch = fakeFetch((url) => {
      if (first) {
        first = false;
        return { status: 429, headers: { 'retry-after': '3' } };
      }
      return byTitle({ 'Ad Astra': [AD_ASTRA] })(url);
    }, clock);
    const { service } = makeService({ fetch, clock });
    await service.request('movie', 'Ad Astra', 'visible');
    expect(fetch.calls).toHaveLength(2);
    expect((fetch.calls[1]?.at ?? 0) - (fetch.calls[0]?.at ?? 0)).toBeGreaterThanOrEqual(3000);
    expect(service.cache.get('movie', 'Ad Astra')?.status).toBe('matched');
  });

  it('offline: a network error keeps the cached match', async () => {
    const clock = fakeClock();
    let online = true;
    const fetch = fakeFetch((url) => (online ? byTitle({ 'Ad Astra': [AD_ASTRA] })(url) : new TypeError('fetch failed')), clock);
    const { service } = makeService({ fetch, clock });
    await service.request('movie', 'Ad Astra', 'visible');
    online = false;
    clock.advance(MATCH_TTL_MS + 1);
    await service.request('movie', 'Ad Astra', 'visible');
    const row = service.cache.get('movie', 'Ad Astra');
    expect(row?.status).toBe('matched');
    expect(row?.tmdbId).toBe(419704);
    // The stale match is still shown.
    expect(service.enrich('movie', [movie(1, 'Ad Astra')])[0]?.enrichmentStatus).toBe('enriched');
  });

  it('a 5xx on an uncached item is reported as error, not stored, and retried after the cooldown', async () => {
    const clock = fakeClock();
    let fail = true;
    const fetch = fakeFetch((url) => (fail ? { status: 503 } : byTitle({ Coco: [{ ...AD_ASTRA, title: 'Coco', original_title: 'Coco' }] })(url)), clock);
    const { service } = makeService({ fetch, clock });
    await service.request('movie', 'Coco', 'visible');
    expect(service.cache.get('movie', 'Coco')).toBeNull();
    expect(service.enrich('movie', [movie(1, 'Coco')])[0]?.enrichmentStatus).toBe('error');
    fail = false;
    clock.advance(60_001);
    service.enrich('movie', [movie(1, 'Coco')]);
    await idle(service);
    expect(service.cache.get('movie', 'Coco')?.status).toBe('matched');
  });

  it('a 401 stops the queue until the key changes', async () => {
    let unauthorized = true;
    const fetch = fakeFetch((url) => (unauthorized ? { status: 401 } : byTitle({ Coco: [] })(url)));
    const { service } = makeService({ fetch });
    await service.request('movie', 'Coco', 'visible');
    expect(service.isActive()).toBe(false);
    await service.request('movie', 'Otra', 'visible');
    expect(fetch.calls).toHaveLength(1);
    expect(service.enrich('movie', [movie(1, 'Otra')])[0]?.enrichmentStatus).toBe('error');

    unauthorized = false;
    service.onKeyChanged();
    await idle(service);
    expect(service.cache.get('movie', 'Coco')?.status).toBe('not_found');
  });

  it('an unreadable stored key behaves like a 401: error status, nothing queued', async () => {
    const fetch = fakeFetch(() => searchBody([]));
    const { service } = makeService({
      fetch,
      getKey: async () => {
        throw new Error('decrypt failed');
      },
    });
    service.enrich('movie', [movie(1, 'Coco')]);
    await idle(service);
    expect(service.isActive()).toBe(false);
    expect(service.enrich('movie', [movie(1, 'Coco')])[0]?.enrichmentStatus).toBe('error');
    expect(service.status().queueLength).toBe(0);
    expect(fetch.calls).toHaveLength(0);
  });

  it('an unexpected error marks the title error for the cooldown instead of pending', async () => {
    const fetch = fakeFetch(() => ({ body: { results: 'not an array' } }));
    const brokenJson: typeof fetch = Object.assign(
      async () => ({ ok: true, status: 200, headers: { get: () => null }, json: async () => { throw new SyntaxError('x'); } }),
      { calls: fetch.calls },
    );
    const { service } = makeService({ fetch: brokenJson });
    await service.request('movie', 'Coco', 'visible');
    expect(service.enrich('movie', [movie(1, 'Coco')])[0]?.enrichmentStatus).toBe('error');
  });

  it('retries "Wonder Woman 1984" without the year filter and with the number in the title', async () => {
    const ww = { id: 297762, title: 'Mujer Maravilla', original_title: 'Wonder Woman', release_date: '2017-05-30' };
    const ww84 = { id: 464052, title: 'Mujer Maravilla 1984', original_title: 'Wonder Woman 1984', release_date: '2020-12-16' };
    const fetch = fakeFetch((url) => {
      if (url.searchParams.get('year')) return searchBody([]);
      return searchBody([ww, ww84]);
    });
    const { service } = makeService({ fetch });
    await service.request('movie', 'Wonder Woman 1984', 'visible');
    const searches = fetch.calls.filter((c) => c.url.pathname === '/3/search/movie');
    expect(searches.map((c) => [c.url.searchParams.get('query'), c.url.searchParams.get('year')])).toEqual([
      ['Wonder Woman', '1984'],
      ['Wonder Woman 1984', null],
    ]);
    expect(service.cache.get('movie', 'Wonder Woman 1984')?.tmdbId).toBe(464052);
  });

  it('the detail request goes through the queue and honors Retry-After', async () => {
    const clock = fakeClock();
    let limited = true;
    const fetch = fakeFetch((url) => {
      if (url.pathname === '/3/movie/419704') {
        if (limited) {
          limited = false;
          return { status: 429, headers: { 'retry-after': '4' } };
        }
        return { body: { runtime: 124 } };
      }
      return byTitle({ 'Ad Astra': [AD_ASTRA] })(url);
    }, clock);
    const { service } = makeService({ fetch, clock });
    const details = await service.details('movie', 'Ad Astra', null);
    expect(details.runtime).toBe(124);
    const detailCalls = fetch.calls.filter((c) => c.url.pathname === '/3/movie/419704');
    expect(detailCalls).toHaveLength(2);
    expect((detailCalls[1]?.at ?? 0) - (detailCalls[0]?.at ?? 0)).toBeGreaterThanOrEqual(4000);
  });

  it('library writes use the 5 s debounce during the background pass', async () => {
    const delays: number[] = [];
    const library = new LibraryDb(createSqlJsDb(':memory:'), {
      setTimer: (_fn, ms) => delays.push(ms),
      clearTimer: () => undefined,
    });
    const { service, catalogDb } = makeService({ fetch: fakeFetch(() => searchBody([])), library });
    catalogDb.exec(`INSERT INTO vod_movies (name, url, added_at) VALUES ('Uno', 'm1', 1)`);
    service.startBackgroundPass();
    await idle(service);
    expect(delays[0]).toBe(LIBRARY_BULK_FLUSH_DELAY_MS);
    library.flush();
    service.cache.putNotFound('movie', 'Otro');
    expect(delays[1]).toBe(LIBRARY_FLUSH_DELAY_MS);
  });

  it('pauses while an ingest runs and runs the background pass after it', async () => {
    const fetch = fakeFetch(() => searchBody([]));
    const { service, catalogDb } = makeService({ fetch });
    catalogDb.exec(`INSERT INTO vod_movies (name, url, added_at) VALUES ('Uno', 'm1', 1), ('Dos', 'm2', 1);
                    INSERT INTO series (name, url, added_at) VALUES ('Show - S01E01', 's1', 1);`);
    service.onIngestStarted();
    expect(service.startBackgroundPass()).toBe(0);
    service.enrich('movie', [movie(9, 'Visible')]);
    await new Promise((resolve) => setImmediate(resolve));
    expect(fetch.calls).toHaveLength(0);
    service.onIngestFinished();
    await idle(service);
    const queried = fetch.calls.map((c) => c.url.searchParams.get('query'));
    expect(queried[0]).toBe('Visible');
    expect(queried).toEqual(expect.arrayContaining(['Uno', 'Dos', 'Show']));
    expect(service.cache.get('series', 'Show')?.status).toBe('not_found');
    expect(service.startBackgroundPass()).toBe(0);
  });

  it('facets list Spanish genres and count only titles on their way', async () => {
    let hang = false;
    const fetch = fakeFetch(byTitle({ 'Ad Astra': [AD_ASTRA] }));
    const hanging: typeof fetch = Object.assign(
      (url: string, init?: Parameters<typeof fetch>[1]) => (hang ? new Promise<never>(() => undefined) : fetch(url, init)),
      { calls: fetch.calls },
    );
    const { service, catalogDb } = makeService({ fetch: hanging });
    await service.request('movie', 'Ad Astra', 'visible');
    // Not queued and no background pass: nothing is on its way.
    expect(service.genreFacets('movie', ['Ad Astra', 'Pendiente'])).toEqual({
      genres: [
        { id: 878, name: 'Ciencia ficción' },
        { id: 18, name: 'Drama' },
      ],
      pending: 0,
    });
    hang = true;
    catalogDb.exec(`INSERT INTO vod_movies (name, url, added_at) VALUES ('Pendiente', 'm1', 1)`);
    expect(service.startBackgroundPass()).toBe(1);
    expect(service.genreFacets('movie', ['Ad Astra', 'Pendiente']).pending).toBe(1);
    // A failed title stops counting.
    const failing = makeService({ fetch: fakeFetch(() => ({ status: 503 })) }).service;
    await failing.request('movie', 'Pendiente', 'visible');
    expect(failing.genreFacets('movie', ['Pendiente']).pending).toBe(0);
    // Without a key it is always 0.
    const noKey = makeService({ fetch, hasKey: () => false }).service;
    expect(noKey.genreFacets('movie', ['Pendiente']).pending).toBe(0);
    expect(service.namesWithGenre('movie', 18)).toEqual(new Set(['Ad Astra']));
    expect(service.namesWithGenre('movie', 28)).toEqual(new Set());
  });
});
