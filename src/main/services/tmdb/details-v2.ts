import type { TmdbCrewMember, TmdbDetails, TmdbSeasonSummary } from '../../../shared/types/ipc.js';
import { tmdbImageUrl, type TmdbContentType } from './genres.js';
import { countryName, languageName, seriesStatusLabel } from './locale-names.js';

/**
 * Fichas v2 (2026-12-12): the extended detail fields, mapped from the same
 * `/movie|tv/{id}` request (`append_to_response` adds `release_dates` or
 * `content_ratings`).
 */
export type DetailsV2 = Pick<
  TmdbDetails,
  | 'tagline'
  | 'voteCount'
  | 'ageRating'
  | 'originalTitle'
  | 'originalLanguage'
  | 'countries'
  | 'releaseDate'
  | 'directors'
  | 'writers'
  | 'creators'
  | 'networks'
  | 'seriesStatus'
  | 'firstAirYear'
  | 'lastAirYear'
  | 'totalEpisodes'
  | 'seasons'
>;

type TmdbCrew = { id?: number; name?: string; job?: string; department?: string; profile_path?: string | null };
type TmdbReleaseDate = { certification?: string; type?: number };

export type TmdbDetailsV2Response = {
  tagline?: string | null;
  vote_count?: number;
  original_title?: string;
  original_name?: string;
  original_language?: string;
  production_countries?: Array<{ iso_3166_1?: string; name?: string }>;
  origin_country?: string[];
  release_date?: string;
  first_air_date?: string | null;
  last_air_date?: string | null;
  status?: string;
  number_of_episodes?: number | null;
  created_by?: TmdbCrew[];
  networks?: Array<{ name?: string }>;
  seasons?: Array<{
    season_number?: number;
    name?: string;
    poster_path?: string | null;
    episode_count?: number;
    air_date?: string | null;
  }>;
  credits?: { crew?: TmdbCrew[] };
  release_dates?: { results?: Array<{ iso_3166_1?: string; release_dates?: TmdbReleaseDate[] }> };
  content_ratings?: { results?: Array<{ iso_3166_1?: string; rating?: string }> };
};

/** Age rating countries, in order of preference. */
const RATING_COUNTRIES = ['CL', 'US'] as const;
const MAX_WRITERS = 4;
/** Theatrical release in TMDB `release_dates`. */
const THEATRICAL = 3;

export function emptyDetailsV2(): DetailsV2 {
  return {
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
  };
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function count(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : null;
}

/** Year of an ISO date ("2011-04-17" → 2011). */
export function yearOf(date: unknown): number | null {
  const match = typeof date === 'string' ? /^(\d{4})-/.exec(date) : null;
  return match ? Number(match[1]) : null;
}

function movieRating(res: TmdbDetailsV2Response, country: string): string | null {
  const entry = res.release_dates?.results?.find((r) => r.iso_3166_1 === country);
  const rated = (entry?.release_dates ?? []).filter((d) => text(d.certification) !== null);
  const best = rated.find((d) => d.type === THEATRICAL) ?? rated[0];
  return best ? text(best.certification) : null;
}

function tvRating(res: TmdbDetailsV2Response, country: string): string | null {
  return text(res.content_ratings?.results?.find((r) => r.iso_3166_1 === country)?.rating);
}

/** Chile's certification, else the United States'. */
export function ageRating(type: TmdbContentType, res: TmdbDetailsV2Response): string | null {
  for (const country of RATING_COUNTRIES) {
    const rating = type === 'movie' ? movieRating(res, country) : tvRating(res, country);
    if (rating) return rating;
  }
  return null;
}

/** Crew members with a name, without repeating a person; `job` overrides TMDB's. */
function crewMembers(list: readonly TmdbCrew[], max: number, job?: string | null): TmdbCrewMember[] {
  const seen = new Set<string>();
  const out: TmdbCrewMember[] = [];
  for (const c of list) {
    const name = text(c.name);
    if (!name) continue;
    const id = typeof c.id === 'number' && Number.isInteger(c.id) && c.id > 0 ? c.id : 0;
    const key = id > 0 ? `id:${id}` : `name:${name}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ id, name, job: job === undefined ? text(c.job) : job, profileUrl: tmdbImageUrl(c.profile_path, 'w185') });
    if (out.length >= max) break;
  }
  return out;
}

function countries(type: TmdbContentType, res: TmdbDetailsV2Response): string[] {
  const fromProduction = (res.production_countries ?? []).map((c) => countryName(c.iso_3166_1, c.name));
  const fromOrigin = (res.origin_country ?? []).map((code) => countryName(code));
  const names = type === 'series' && fromOrigin.length > 0 ? fromOrigin : fromProduction;
  return [...new Set(names.filter((n): n is string => n !== null))];
}

/** Season list with specials (season 0) last. */
function seasons(res: TmdbDetailsV2Response): TmdbSeasonSummary[] {
  return (res.seasons ?? [])
    .filter((s) => count(s.season_number) !== null)
    .map((s) => ({
      seasonNumber: s.season_number ?? 0,
      name: text(s.name),
      posterUrl: tmdbImageUrl(s.poster_path, 'w342'),
      episodeCount: count(s.episode_count),
      airYear: yearOf(s.air_date),
    }))
    .sort((a, b) => (a.seasonNumber === 0 ? 1 : 0) - (b.seasonNumber === 0 ? 1 : 0) || a.seasonNumber - b.seasonNumber);
}

export function mapDetailsV2(type: TmdbContentType, res: TmdbDetailsV2Response): DetailsV2 {
  const crew = res.credits?.crew ?? [];
  const isMovie = type === 'movie';
  return {
    tagline: text(res.tagline),
    voteCount: count(res.vote_count),
    ageRating: ageRating(type, res),
    originalTitle: text(isMovie ? res.original_title : res.original_name),
    originalLanguage: languageName(res.original_language),
    countries: countries(type, res),
    releaseDate: isMovie ? text(res.release_date) : null,
    directors: isMovie ? crewMembers(crew.filter((c) => c.job === 'Director'), MAX_WRITERS) : [],
    writers: isMovie ? crewMembers(crew.filter((c) => c.department === 'Writing'), MAX_WRITERS) : [],
    creators: isMovie ? [] : crewMembers(res.created_by ?? [], MAX_WRITERS, null),
    networks: isMovie ? [] : [...new Set((res.networks ?? []).map((n) => text(n.name)).filter((n): n is string => n !== null))],
    seriesStatus: isMovie ? null : seriesStatusLabel(res.status),
    firstAirYear: isMovie ? null : yearOf(res.first_air_date),
    lastAirYear: isMovie ? null : yearOf(res.last_air_date),
    totalEpisodes: isMovie ? null : count(res.number_of_episodes),
    seasons: isMovie ? [] : seasons(res),
  };
}

function storedCrew(value: unknown): TmdbCrewMember[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((c): c is Record<string, unknown> => typeof c === 'object' && c !== null && typeof c.name === 'string')
    .map((c) => ({
      id: typeof c.id === 'number' ? c.id : 0,
      name: String(c.name),
      job: typeof c.job === 'string' ? c.job : null,
      profileUrl: typeof c.profileUrl === 'string' ? c.profileUrl : null,
    }));
}

function storedSeasons(value: unknown): TmdbSeasonSummary[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((s): s is Record<string, unknown> => typeof s === 'object' && s !== null && typeof s.seasonNumber === 'number')
    .map((s) => ({
      seasonNumber: Number(s.seasonNumber),
      name: typeof s.name === 'string' ? s.name : null,
      posterUrl: typeof s.posterUrl === 'string' ? s.posterUrl : null,
      episodeCount: typeof s.episodeCount === 'number' ? s.episodeCount : null,
      airYear: typeof s.airYear === 'number' ? s.airYear : null,
    }));
}

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}

function storedText(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function storedNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** The v2 fields of stored details; missing or malformed ones are null / []. */
export function parseDetailsV2(raw: Record<string, unknown>): DetailsV2 {
  return {
    tagline: storedText(raw.tagline),
    voteCount: storedNumber(raw.voteCount),
    ageRating: storedText(raw.ageRating),
    originalTitle: storedText(raw.originalTitle),
    originalLanguage: storedText(raw.originalLanguage),
    countries: strings(raw.countries),
    releaseDate: storedText(raw.releaseDate),
    directors: storedCrew(raw.directors),
    writers: storedCrew(raw.writers),
    creators: storedCrew(raw.creators),
    networks: strings(raw.networks),
    seriesStatus: storedText(raw.seriesStatus),
    firstAirYear: storedNumber(raw.firstAirYear),
    lastAirYear: storedNumber(raw.lastAirYear),
    totalEpisodes: storedNumber(raw.totalEpisodes),
    seasons: storedSeasons(raw.seasons),
  };
}
