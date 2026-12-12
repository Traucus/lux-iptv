/**
 * Test factories for the TMDB payloads main returns to the renderer
 * (`tmdb:details` v2 and `tmdb:season`). Every v2 field starts empty, so a
 * test only spells out what it checks.
 */
import type { TmdbDetails, TmdbSeasonDetails } from '../../src/shared/types/ipc';

export function tmdbDetails(overrides: Partial<TmdbDetails> = {}): TmdbDetails {
  return {
    status: 'enriched',
    tmdbId: 1,
    title: null,
    overview: null,
    posterUrl: null,
    backdropUrl: null,
    genres: [],
    runtime: null,
    voteAverage: null,
    year: null,
    cast: [],
    trailerKey: null,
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
    ...overrides,
  };
}

/** What main returns for a title TMDB does not know. */
export function notFoundTmdbDetails(): TmdbDetails {
  return tmdbDetails({ status: 'not_found', tmdbId: null });
}

export function tmdbSeason(overrides: Partial<TmdbSeasonDetails> = {}): TmdbSeasonDetails {
  return {
    status: 'enriched',
    seasonNumber: 1,
    name: null,
    overview: null,
    posterUrl: null,
    airYear: null,
    cast: [],
    episodes: [],
    ...overrides,
  };
}
