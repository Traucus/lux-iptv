import { describe, it, expect, beforeAll } from 'vitest';
import { initSqlJsModule } from '../../../../src/main/db/sqljs-adapter';
import { mapDetailsResponse, pickTrailerKey } from '../../../../src/main/services/tmdb/details';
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
    expect(mapped.cast[0]).toEqual({ name: 'Actor 11', character: null, profileUrl: null });
    expect(mapped.cast.find((c) => c.name === 'Actor 0')).toBeUndefined();
    expect(mapped.trailerKey).toBe('trailerES00');
    expect(mapDetailsResponse('movie', { runtime: 123 }).runtime).toBe(123);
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
      backdropUrl: 'https://image.tmdb.org/t/p/w1280/got-back.jpg',
      runtime: 57,
      voteAverage: 8.4,
      year: 2011,
      trailerKey: 'trailerES00',
    });
    expect(details.cast).toHaveLength(10);
    const detailCall = fetch.calls.find((c) => c.url.pathname === '/3/tv/1399');
    expect(detailCall?.url.searchParams.get('append_to_response')).toBe('credits,videos');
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

  it('not found or no key gives empty details', async () => {
    const { service } = makeService({ fetch: fakeFetch(() => searchBody([])) });
    expect(await service.details('movie', 'Nada', null)).toMatchObject({ status: 'not_found', cast: [], trailerKey: null });
    const noKey = makeService({ fetch: fakeFetch(() => searchBody([])), hasKey: () => false }).service;
    expect((await noKey.details('movie', 'Nada', null)).status).toBe('not_found');
  });
});
