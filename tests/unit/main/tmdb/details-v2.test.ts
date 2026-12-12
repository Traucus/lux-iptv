import { describe, it, expect, beforeAll } from 'vitest';
import { initSqlJsModule } from '../../../../src/main/db/sqljs-adapter';
import { mapDetailsResponse, parseStoredDetails } from '../../../../src/main/services/tmdb/details';
import { ageRating, mapDetailsV2, parseDetailsV2 } from '../../../../src/main/services/tmdb/details-v2';
import { countryName, languageName, seriesStatusLabel } from '../../../../src/main/services/tmdb/locale-names';
import { fakeFetch, makeService } from './helpers';

beforeAll(async () => {
  await initSqlJsModule();
});

const MOVIE = {
  id: 949,
  runtime: 170,
  tagline: '  Una ciudad. Dos hombres.  ',
  vote_count: 7123,
  original_title: 'Heat',
  original_language: 'en',
  release_date: '1995-12-15',
  production_countries: [{ iso_3166_1: 'US', name: 'United States of America' }],
  credits: {
    cast: [{ id: 1158, name: 'Al Pacino', character: 'Vincent', order: 0 }],
    crew: [
      { id: 638, name: 'Michael Mann', job: 'Director', department: 'Directing', profile_path: '/mann.jpg' },
      { id: 638, name: 'Michael Mann', job: 'Screenplay', department: 'Writing' },
      { id: 638, name: 'Michael Mann', job: 'Writer', department: 'Writing' },
      { id: 2, name: 'W2', job: 'Novel', department: 'Writing' },
      { id: 3, name: 'W3', job: 'Story', department: 'Writing' },
      { id: 4, name: 'W4', job: 'Writer', department: 'Writing' },
      { id: 5, name: 'W5', job: 'Writer', department: 'Writing' },
      { id: 9, name: 'Dante Spinotti', job: 'Director of Photography', department: 'Camera' },
    ],
  },
  release_dates: {
    results: [
      { iso_3166_1: 'US', release_dates: [{ certification: '', type: 1 }, { certification: 'R', type: 3 }] },
      { iso_3166_1: 'CL', release_dates: [{ certification: '', type: 4 }, { certification: '14', type: 5 }, { certification: '18', type: 3 }] },
    ],
  },
};

const SERIES = {
  id: 73586,
  tagline: '',
  vote_count: 2500,
  original_name: 'Yellowstone',
  original_language: 'en',
  origin_country: ['US'],
  production_countries: [{ iso_3166_1: 'CA', name: 'Canada' }],
  status: 'Returning Series',
  first_air_date: '2018-06-20',
  last_air_date: '2024-12-15',
  number_of_episodes: 53,
  created_by: [{ id: 77, name: 'Taylor Sheridan', profile_path: '/ts.jpg' }, { name: '' }],
  networks: [{ name: 'Paramount Network' }, { name: 'Paramount Network' }],
  seasons: [
    { season_number: 0, name: 'Especiales', poster_path: null, episode_count: 4, air_date: null },
    { season_number: 2, name: 'Temporada 2', poster_path: '/s2.jpg', episode_count: 10, air_date: '2019-06-19' },
    { season_number: 1, name: 'Temporada 1', poster_path: '/s1.jpg', episode_count: 9, air_date: '2018-06-20' },
  ],
  content_ratings: { results: [{ iso_3166_1: 'US', rating: 'TV-MA' }] },
};

describe('TMDB details v2 mapping', () => {
  it('movie: tagline, votes, Chile rating (theatrical first), crew, language, country and release date', () => {
    const mapped = mapDetailsResponse('movie', MOVIE);
    expect(mapped).toMatchObject({
      v: 2,
      tagline: 'Una ciudad. Dos hombres.',
      voteCount: 7123,
      ageRating: '18',
      originalTitle: 'Heat',
      originalLanguage: 'Inglés',
      countries: ['Estados Unidos'],
      releaseDate: '1995-12-15',
      creators: [],
      networks: [],
      seriesStatus: null,
      seasons: [],
      totalEpisodes: null,
    });
    expect(mapped.directors).toEqual([
      { id: 638, name: 'Michael Mann', job: 'Director', profileUrl: 'https://image.tmdb.org/t/p/w185/mann.jpg' },
    ]);
    // Writing department, one entry per person, at most 4.
    expect(mapped.writers.map((w) => [w.name, w.job])).toEqual([
      ['Michael Mann', 'Screenplay'],
      ['W2', 'Novel'],
      ['W3', 'Story'],
      ['W4', 'Writer'],
    ]);
  });

  it('movie rating falls back to the United States, then to null', () => {
    const usOnly = { release_dates: { results: [MOVIE.release_dates.results[0]!] } };
    expect(ageRating('movie', usOnly)).toBe('R');
    const chileBlank = {
      release_dates: {
        results: [
          { iso_3166_1: 'CL', release_dates: [{ certification: ' ', type: 3 }] },
          { iso_3166_1: 'US', release_dates: [{ certification: 'PG-13', type: 4 }] },
        ],
      },
    };
    expect(ageRating('movie', chileBlank)).toBe('PG-13');
    expect(ageRating('movie', {})).toBeNull();
  });

  it('series: content rating, creators, networks, status, years, episodes and seasons (specials last)', () => {
    const mapped = mapDetailsV2('series', SERIES);
    expect(mapped).toMatchObject({
      tagline: null,
      voteCount: 2500,
      ageRating: 'TV-MA',
      originalTitle: 'Yellowstone',
      originalLanguage: 'Inglés',
      countries: ['Estados Unidos'],
      releaseDate: null,
      directors: [],
      writers: [],
      networks: ['Paramount Network'],
      seriesStatus: 'En emisión',
      firstAirYear: 2018,
      lastAirYear: 2024,
      totalEpisodes: 53,
    });
    expect(mapped.creators).toEqual([
      { id: 77, name: 'Taylor Sheridan', job: null, profileUrl: 'https://image.tmdb.org/t/p/w185/ts.jpg' },
    ]);
    expect(mapped.seasons).toEqual([
      { seasonNumber: 1, name: 'Temporada 1', posterUrl: 'https://image.tmdb.org/t/p/w342/s1.jpg', episodeCount: 9, airYear: 2018 },
      { seasonNumber: 2, name: 'Temporada 2', posterUrl: 'https://image.tmdb.org/t/p/w342/s2.jpg', episodeCount: 10, airYear: 2019 },
      { seasonNumber: 0, name: 'Especiales', posterUrl: null, episodeCount: 4, airYear: null },
    ]);
    const chile = { content_ratings: { results: [{ iso_3166_1: 'US', rating: 'TV-14' }, { iso_3166_1: 'CL', rating: '14' }] } };
    expect(ageRating('series', chile)).toBe('14');
    // Without origin_country, production countries are used.
    expect(mapDetailsV2('series', { production_countries: [{ iso_3166_1: 'CA', name: 'Canada' }] }).countries).toEqual(['Canadá']);
  });

  it('missing data is null or empty', () => {
    expect(mapDetailsV2('movie', {})).toEqual({
      tagline: null,
      voteCount: null,
      ageRating: null,
      originalTitle: null,
      originalLanguage: null,
      countries: [],
      releaseDate: null,
      directors: [],
      writers: [],
      creators: [],
      networks: [],
      seriesStatus: null,
      firstAirYear: null,
      lastAirYear: null,
      totalEpisodes: null,
      seasons: [],
    });
  });

  it('status labels, language and country names in Spanish', () => {
    expect(seriesStatusLabel('Ended')).toBe('Finalizada');
    expect(seriesStatusLabel('Canceled')).toBe('Cancelada');
    expect(seriesStatusLabel('In Production')).toBe('En producción');
    expect(seriesStatusLabel('Planned')).toBe('Planned');
    expect(seriesStatusLabel('')).toBeNull();
    expect(languageName('ja')).toBe('Japonés');
    expect(languageName('ko')).toBe('Coreano');
    expect(languageName('xx')).toBeNull();
    expect(languageName(undefined)).toBeNull();
    // Not in the small map: Intl (capitalized), else the code.
    expect(['Islandés', 'is']).toContain(languageName('is'));
    expect(['España', 'ES']).toContain(countryName('ES'));
    expect(countryName(undefined, 'Atlantis')).toBe('Atlantis');
    expect(countryName(undefined)).toBeNull();
  });

  it('parses stored v2 fields defensively', () => {
    const parsed = parseDetailsV2({
      tagline: 5,
      countries: ['Chile', 3],
      directors: [{ id: 1, name: 'D', job: 'Director' }, { name: 2 }, null],
      seasons: [{ seasonNumber: 1, name: 'T1' }, { seasonNumber: 'x' }],
      voteCount: Number.NaN,
    });
    expect(parsed.tagline).toBeNull();
    expect(parsed.voteCount).toBeNull();
    expect(parsed.countries).toEqual(['Chile']);
    expect(parsed.directors).toEqual([{ id: 1, name: 'D', job: 'Director', profileUrl: null }]);
    expect(parsed.seasons).toEqual([{ seasonNumber: 1, name: 'T1', posterUrl: null, episodeCount: null, airYear: null }]);
    expect(parseStoredDetails('null')).toBeNull();
  });
});

describe('TMDB details v2 in the service', () => {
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
  // Stored before fichas v2: cast with ids, but no `v` marker and no v2 fields.
  const V1_HEAT = { runtime: 170, genres: ['Acción'], cast: [{ id: 1158, name: 'Al Pacino', character: 'Vincent', profileUrl: null }] };

  it('movie request appends release_dates; the poster is w500', async () => {
    const fetch = fakeFetch(() => ({ body: MOVIE }));
    const { service } = makeService({ fetch });
    service.cache.putMatch('movie', 'Heat', HEAT);
    const details = await service.details('movie', 'Heat', null);
    const [call] = fetch.calls;
    expect(call?.url.pathname).toBe('/3/movie/949');
    expect(call?.url.searchParams.get('append_to_response')).toBe('credits,videos,release_dates');
    expect(details.posterUrl).toBe('https://image.tmdb.org/t/p/w500/p.jpg');
    expect(details).toMatchObject({ ageRating: '18', voteCount: 7123, originalLanguage: 'Inglés' });
  });

  it('details stored before v2 are refetched once; v2 rows with missing fields are final', async () => {
    let answer: { status?: number; body?: unknown } = { status: 500 };
    const fetch = fakeFetch(() => answer);
    const { service } = makeService({ fetch });
    service.cache.putMatch('movie', 'Heat', HEAT);
    service.cache.putDetails('movie', 'Heat', JSON.stringify(V1_HEAT));
    const calls = () => fetch.calls.length;

    // Refetch fails: the stored details are served, with v2 fields empty.
    const stale = await service.details('movie', 'Heat', null);
    expect(calls()).toBe(1);
    expect(stale).toMatchObject({ runtime: 170, tagline: null, ageRating: null, directors: [], countries: [] });
    expect(stale.cast[0]?.id).toBe(1158);
    expect(service.cache.get('movie', 'Heat')?.detailsJson).toBe(JSON.stringify(V1_HEAT));

    // TMDB has no tagline or rating for it: stored with the v2 marker, so no more requests.
    answer = { body: { runtime: 170, credits: { cast: V1_HEAT.cast.map((c) => ({ id: c.id, name: c.name })) } } };
    const refetched = await service.details('movie', 'Heat', null);
    expect(calls()).toBe(2);
    expect(refetched.tagline).toBeNull();
    await service.details('movie', 'Heat', null);
    await service.details('movie', 'Heat', null);
    expect(calls()).toBe(2);
  });

  it('details stored before v2 are served without a key and not requested', async () => {
    const fetch = fakeFetch(() => ({ status: 500 }));
    const { service } = makeService({ fetch, hasKey: () => false });
    service.cache.putMatch('movie', 'Heat', HEAT);
    service.cache.putDetails('movie', 'Heat', JSON.stringify(V1_HEAT));
    const details = await service.details('movie', 'Heat', null);
    expect(details).toMatchObject({ runtime: 170, seasons: [], seriesStatus: null });
    expect(fetch.calls).toHaveLength(0);
  });
});
