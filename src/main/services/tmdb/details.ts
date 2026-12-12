import type { CatalogEnrichmentStatus, TmdbCastMember, TmdbDetails } from '../../../shared/types/ipc.js';
import type { TmdbCacheRow } from './cache.js';
import { genreName, tmdbImageUrl, type TmdbContentType } from './genres.js';

type TmdbVideo = { key?: string; site?: string; type?: string; iso_639_1?: string | null };
type TmdbCast = { name?: string; character?: string | null; profile_path?: string | null; order?: number };

export type TmdbDetailsResponse = {
  id?: number;
  overview?: string;
  genres?: Array<{ id?: number; name?: string }>;
  runtime?: number | null;
  episode_run_time?: number[];
  credits?: { cast?: TmdbCast[] };
  videos?: { results?: TmdbVideo[] };
};

/** What library.db keeps from a details response. */
export type StoredDetails = {
  runtime: number | null;
  genres: string[];
  cast: TmdbCastMember[];
  trailerKey: string | null;
  overview: string | null;
};

const YOUTUBE_KEY = /^[A-Za-z0-9_-]{11}$/;

/** YouTube trailer: Spanish trailer, any trailer, Spanish teaser, any teaser. */
export function pickTrailerKey(videos: readonly TmdbVideo[]): string | null {
  const youtube = videos.filter((v) => v.site === 'YouTube' && typeof v.key === 'string' && YOUTUBE_KEY.test(v.key));
  const rank = (v: TmdbVideo): number => {
    const typeRank = v.type === 'Trailer' ? 0 : v.type === 'Teaser' ? 2 : 4;
    return typeRank + (v.iso_639_1 === 'es' ? 0 : 1);
  };
  const best = [...youtube].sort((a, b) => rank(a) - rank(b))[0];
  return best?.key ?? null;
}

export function mapDetailsResponse(type: TmdbContentType, res: TmdbDetailsResponse): StoredDetails {
  const runtimeRaw = type === 'movie' ? res.runtime : res.episode_run_time?.find((n) => n > 0);
  const genres = (res.genres ?? [])
    .map((g) => (typeof g.id === 'number' ? genreName(type, g.id) : null) ?? g.name ?? null)
    .filter((g): g is string => typeof g === 'string' && g.length > 0);
  const cast = [...(res.credits?.cast ?? [])]
    .filter((c) => typeof c.name === 'string' && c.name.length > 0)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .slice(0, 10)
    .map((c) => ({
      name: c.name ?? '',
      character: c.character?.trim() ? c.character.trim() : null,
      profileUrl: tmdbImageUrl(c.profile_path, 'w185'),
    }));
  return {
    runtime: typeof runtimeRaw === 'number' && runtimeRaw > 0 ? runtimeRaw : null,
    genres,
    cast,
    trailerKey: pickTrailerKey(res.videos?.results ?? []),
    overview: res.overview?.trim() ? res.overview.trim() : null,
  };
}

export function parseStoredDetails(json: string | null): StoredDetails | null {
  if (!json) return null;
  try {
    const parsed = JSON.parse(json) as Partial<StoredDetails>;
    return {
      runtime: typeof parsed.runtime === 'number' ? parsed.runtime : null,
      genres: Array.isArray(parsed.genres) ? parsed.genres.filter((g) => typeof g === 'string') : [],
      cast: Array.isArray(parsed.cast) ? parsed.cast : [],
      trailerKey: typeof parsed.trailerKey === 'string' ? parsed.trailerKey : null,
      overview: typeof parsed.overview === 'string' ? parsed.overview : null,
    };
  } catch {
    return null;
  }
}

export function emptyDetails(status: CatalogEnrichmentStatus): TmdbDetails {
  return {
    status,
    tmdbId: null,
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
  };
}

export function buildTmdbDetails(
  type: TmdbContentType,
  row: TmdbCacheRow,
  stored: StoredDetails | null,
): TmdbDetails {
  const summaryGenres = row.genreIds.map((id) => genreName(type, id)).filter((g): g is string => g !== null);
  return {
    status: 'enriched',
    tmdbId: row.tmdbId,
    title: row.title,
    overview: row.overview ?? stored?.overview ?? null,
    posterUrl: tmdbImageUrl(row.posterPath, 'w342'),
    backdropUrl: tmdbImageUrl(row.backdropPath, 'w1280'),
    genres: stored && stored.genres.length > 0 ? stored.genres : summaryGenres,
    runtime: stored?.runtime ?? null,
    voteAverage: row.voteAverage,
    year: row.releaseYear,
    cast: stored?.cast ?? [],
    trailerKey: stored?.trailerKey ?? null,
  };
}
