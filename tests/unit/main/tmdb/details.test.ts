import { describe, it, expect, beforeAll } from 'vitest';
import { initSqlJsModule } from '../../../../src/main/db/sqljs-adapter';
import { mapDetailsResponse, parseStoredDetails, pickTrailerKey } from '../../../../src/main/services/tmdb/details';
import { fakeFetch, makeService, searchBody } from './helpers';

beforeAll(async () => {
  await initSqlJsModule();
});

const SEARCH_RESULT = {
  id: 1399,
  name: 'El juego de tronos',
  original_name: 'Game of Thrones',
  overview: 'Siete reinos.',
  poster_path: '/got.jpg',
  backdrop_path: '/got-back.jpg',
  vote_average: 8.4,
  first_air_date: '2011-04-17',
  genre_ids: [10765, 18],
};

const cast = Array.from({ length: 12 }, (_, i) => ({
  id: 100 + i,
  name: `Actor ${i}`,
  character: i === 0 ? 'Jon Snow' : '',
  profile_path: i === 0 ? '/jon.jpg' : null,
  order: 11 - i,
}));

const DETAILS = {
  id: 1399,
  overview: '',
  genres: [
    { id: 10765, name: 'Sci-Fi & Fantasy' },
    { id: 99999, name: 'Género raro' },
  ],
  episode_run_time: [0, 57],
  credits: { cast },
  videos: {
    results: [
      { key: 'teaserES000', site: 'YouTube', type: 'Teaser', iso_639_1: 'es' },
      { key: 'trailerEN00', site: 'YouTube', type: 'Trailer', iso_639_1: 'en' },
      { key: 'trailerES00', site: 'YouTube', type: 'Trailer', iso_639_1: 'es' },
      { key: 'vimeo', site: 'Vimeo', type: 'Trailer', iso_639_1: 'es' },
    ],
  },
};

describe('TMDB details', () => {
  it('maps runtime, Spanish genres, 10 cast members by order and the Spanish trailer', () => {
    const mapped = mapDetailsResponse('series', DETAILS);
    expect(mapped.runtime).toBe(57);
    expect(mapped.genres).toEqual(['Ciencia ficción y fantasía', 'Género raro']);
    expect(mapped.cast).toHaveLength(10);
    expect(mapped.cast[0]).toEqual({ id: 111, name: 'Actor 11', character: null, profileUrl: null });
    expect(mapDetailsResponse('movie', { credits: { cast: [{ name: 'Sin id' }] } }).cast[0]?.id).toBe(0);
    expect(mapped.cast.find((c) => c.name === 'Actor 0')).toBeUndefined();
    expect(mapped.trailerKey).toBe('trailerES00');
    expect(mapDetailsResponse('movie', { runtime: 123 }).runtime).toBe(123);
  });

  it('stored cast is stale only when a member has no numeric id', () => {
    expect(parseStoredDetails('{"cast":[{"name":"Sin id"}]}')?.castWithoutIds).toBe(true);
    // Stored after ids were kept: TMDB gave none, so 0 is final (no refetch loop).
    expect(parseStoredDetails('{"cast":[{"id":0,"name":"x"},{"id":5,"name":"y"}]}')?.castWithoutIds).toBe(false);
    expect(parseStoredDetails('{"cast":[]}')?.castWithoutIds).toBe(false);
    expect(parseStoredDetails('{}')?.castWithoutIds).toBe(false);
  });

  it('trailer preference: Spanish trailer, any trailer, teaser; YouTube ids only', () => {
    expect(pickTrailerKey([{ key: 'trailerEN00', site: 'YouTube', type: 'Trailer', iso_639_1: 'en' }])).toBe('trailerEN00');
    expect(pickTrailerKey([{ key: 'teaserES000', site: 'YouTube', type: 'Teaser', iso_639_1: 'es' }])).toBe('teaserES000');
    expect(pickTrailerKey([{ key: 'bad key', site: 'YouTube', type: 'Trailer' }])).toBeNull();
    expect(pickTrailerKey([])).toBeNull();
  });

  it('tmdb details: ensures the summary first, fetches credits and videos once, then serves the cache', async () => {
    const fetch = fakeFetch((url) => {
      if (url.pathname === '/3/search/tv') return searchBody([SEARCH_RESULT]);
      if (url.pathname === '/3/tv/1399') return { body: DETAILS };
      return { status: 404 };
    });
    const { service } = makeService({ fetch });
    const details = await service.details('series', 'Game of Thrones - S01E01 - Winter', null);
    expect(details).toMatchObject({
      status: 'enriched',
      tmdbId: 1399,
      title: 'El juego de tronos',
      overview: 'Siete reinos.',
      backdropUrl: 'https://image.tmdb.org/t/p/original/got-back.jpg',
      runtime: 57,
      voteAverage: 8.4,
      year: 2011,
      trailerKey: 'trailerES00',
    });
    expect(details.cast).toHaveLength(10);
    const detailCall = fetch.calls.find((c) => c.url.pathname === '/3/tv/1399');
    expect(detailCall?.url.searchParams.get('append_to_response')).toBe('credits,videos,content_ratings');
    expect(detailCall?.url.searchParams.get('language')).toBe('es-MX');

    const calls = fetch.calls.length;
    await service.details('series', 'Game of Thrones', null);
    expect(fetch.calls.length).toBe(calls);
    // The list reads now carry the runtime too.
    const [item] = service.enrich('series', [
      {
        id: 1,
        name: 'Game of Thrones',
        url: 'u',
        groupTitle: null,
        cover: null,
        year: null,
        contentType: 'series',
        mediaFormat: 'unknown',
        httpHeaders: {},
        containerExtension: '',
        directSource: '',
      },
    ]);
    expect(item?.runtime).toBe(57);
  });

  const HEAT = {
    tmdbId: 949,
    title: 'Fuego contra fuego',
    overview: 'o',
    posterPath: '/p.jpg',
    backdropPath: '/heat.jpg',
    voteAverage: 7.9,
    releaseYear: 1995,
    genreIds: [28],
  };
  const OLD_HEAT = { runtime: 170, genres: ['Acción'], cast: [{ name: 'Al Pacino', character: 'Vincent', profileUrl: null }] };
  const OLD_CAST = [{ id: 0, name: 'Al Pacino', character: 'Vincent', profileUrl: null }];

  it('cast cached before person ids is refetched; a failed refetch keeps it with id 0', async () => {
    let answer: { status?: number; body?: unknown } = { status: 500 };
    const fetch = fakeFetch(() => answer);
    const { service } = makeService({ fetch });
    service.cache.putMatch('movie', 'Heat', HEAT);
    service.cache.putDetails('movie', 'Heat', JSON.stringify(OLD_HEAT));
    const detailCalls = () => fetch.calls.filter((c) => c.url.pathname === '/3/movie/949').length;

    // Fresh (just stored) but without ids: asked again; TMDB fails, the old cast stays.
    expect((await service.details('movie', 'Heat', null)).cast).toEqual(OLD_CAST);
    expect(detailCalls()).toBeGreaterThan(0);
    expect(service.cache.get('movie', 'Heat')?.detailsJson).toBe(JSON.stringify(OLD_HEAT));

    answer = { body: { runtime: 170, credits: { cast: [{ id: 1158, name: 'Al Pacino', character: 'Vincent' }] } } };
    const refetched = await service.details('movie', 'Heat', null);
    expect(refetched.cast).toEqual([{ id: 1158, name: 'Al Pacino', character: 'Vincent', profileUrl: null }]);
    const calls = detailCalls();
    await service.details('movie', 'Heat', null);
    expect(detailCalls()).toBe(calls);
  });

  it('cast without ids: a 401 on the refetch keeps the stored cast', async () => {
    const fetch = fakeFetch(() => ({ status: 401 }));
    const { service } = makeService({ fetch });
    service.cache.putMatch('movie', 'Heat', HEAT);
    service.cache.putDetails('movie', 'Heat', JSON.stringify(OLD_HEAT));
    expect((await service.details('movie', 'Heat', null)).cast).toEqual(OLD_CAST);
    expect(fetch.calls).toHaveLength(1);
    expect((await service.details('movie', 'Heat', null)).cast).toEqual(OLD_CAST);
    expect(fetch.calls).toHaveLength(1);
  });

  it('details cached before person ids load with id 0 without a key; lists keep w1280', async () => {
    const fetch = fakeFetch(() => ({ status: 500 }));
    const { service } = makeService({ fetch, hasKey: () => false });
    service.cache.putMatch('movie', 'Heat', HEAT);
    service.cache.putDetails('movie', 'Heat', JSON.stringify(OLD_HEAT));
    const details = await service.details('movie', 'Heat', null);
    expect(details.cast).toEqual(OLD_CAST);
    expect(details.backdropUrl).toBe('https://image.tmdb.org/t/p/original/heat.jpg');
    expect(fetch.calls).toHaveLength(0);
    const [item] = service.enrich('movie', [
      {
        id: 1,
        name: 'Heat',
        url: 'u',
        groupTitle: null,
        cover: null,
        year: null,
        contentType: 'movie',
        mediaFormat: 'unknown',
        httpHeaders: {},
        containerExtension: '',
        directSource: '',
      },
    ]);
    expect(item?.backdropUrl).toBe('https://image.tmdb.org/t/p/w1280/heat.jpg');
  });

  it('not found or no key gives empty details', async () => {
    const { service } = makeService({ fetch: fakeFetch(() => searchBody([])) });
    expect(await service.details('movie', 'Nada', null)).toMatchObject({ status: 'not_found', cast: [], trailerKey: null });
    const noKey = makeService({ fetch: fakeFetch(() => searchBody([])), hasKey: () => false }).service;
    expect((await noKey.details('movie', 'Nada', null)).status).toBe('not_found');
  });
});
