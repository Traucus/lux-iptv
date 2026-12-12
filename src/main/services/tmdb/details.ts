import type { CatalogEnrichmentStatus, TmdbCastMember, TmdbDetails } from '../../../shared/types/ipc.js';
import type { TmdbCacheRow } from './cache.js';
import { emptyDetailsV2, mapDetailsV2, parseDetailsV2, type DetailsV2, type TmdbDetailsV2Response } from './details-v2.js';
import { genreName, tmdbImageUrl, type TmdbContentType } from './genres.js';

/**
 * Version written with stored details. Rows without it were stored before
 * fichas v2 and are refetched; with it, a missing field is final.
 */
export const STORED_DETAILS_VERSION = 2;

type TmdbVideo = { key?: string; site?: string; type?: string; iso_639_1?: string | null };
type TmdbCast = {
  id?: number;
  name?: string;
  character?: string | null;
  profile_path?: string | null;
  order?: number;
};

function personId(value: unknown): number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : 0;
}

export type TmdbDetailsResponse = TmdbDetailsV2Response & {
  id?: number;
  overview?: string;
  genres?: Array<{ id?: number; name?: string }>;
  runtime?: number | null;
  episode_run_time?: number[];
  credits?: TmdbDetailsV2Response['credits'] & { cast?: TmdbCast[] };
  videos?: { results?: TmdbVideo[] };
};

/** What library.db keeps from a details response. */
export type StoredDetails = DetailsV2 & {
  v: number;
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
      id: personId(c.id),
      name: c.name ?? '',
      character: c.character?.trim() ? c.character.trim() : null,
      profileUrl: tmdbImageUrl(c.profile_path, 'w185'),
    }));
  return {
    v: STORED_DETAILS_VERSION,
    runtime: typeof runtimeRaw === 'number' && runtimeRaw > 0 ? runtimeRaw : null,
    genres,
    cast,
    trailerKey: pickTrailerKey(res.videos?.results ?? []),
    overview: res.overview?.trim() ? res.overview.trim() : null,
    ...mapDetailsV2(type, res),
  };
}

/**
 * Cast stored before person ids were kept has no `id`: 0 (not clickable)
 * until a refetch succeeds (see `castWithoutIds`).
 */
function storedCastMember(raw: Partial<TmdbCastMember>): TmdbCastMember {
  return {
    id: personId(raw.id),
    name: typeof raw.name === 'string' ? raw.name : '',
    character: typeof raw.character === 'string' ? raw.character : null,
    profileUrl: typeof raw.profileUrl === 'string' ? raw.profileUrl : null,
  };
}

/**
 * Stored details as read back. `castWithoutIds` is true when some stored cast
 * member has no numeric person id (saved before ids were kept): the details
 * are then stale and refetched when TMDB is available. `beforeV2` is true
 * for details stored before fichas v2 (no `v` marker): stale the same way,
 * served with the v2 fields null / [] until a refetch succeeds.
 */
export type ParsedStoredDetails = StoredDetails & { castWithoutIds: boolean; beforeV2: boolean };

export function parseStoredDetails(json: string | null): ParsedStoredDetails | null {
  if (!json) return null;
  try {
    const parsed = JSON.parse(json) as Partial<StoredDetails>;
    if (typeof parsed !== 'object' || parsed === null) return null;
    const rawCast: Array<Partial<TmdbCastMember>> = Array.isArray(parsed.cast) ? parsed.cast : [];
    const beforeV2 = typeof parsed.v !== 'number' || parsed.v < STORED_DETAILS_VERSION;
    return {
      ...(beforeV2 ? emptyDetailsV2() : parseDetailsV2(parsed as Record<string, unknown>)),
      v: typeof parsed.v === 'number' ? parsed.v : 1,
      beforeV2,
      runtime: typeof parsed.runtime === 'number' ? parsed.runtime : null,
      genres: Array.isArray(parsed.genres) ? parsed.genres.filter((g) => typeof g === 'string') : [],
      cast: rawCast.map(storedCastMember),
      trailerKey: typeof parsed.trailerKey === 'string' ? parsed.trailerKey : null,
      overview: typeof parsed.overview === 'string' ? parsed.overview : null,
      castWithoutIds: rawCast.some((c) => typeof c?.id !== 'number'),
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
    ...emptyDetailsV2(),
  };
}

/** Only the v2 keys (stored details carry other keys too). */
function pickDetailsV2(stored: DetailsV2): DetailsV2 {
  const out = emptyDetailsV2();
  for (const key of Object.keys(out) as Array<keyof DetailsV2>) {
    (out as Record<keyof DetailsV2, unknown>)[key] = stored[key];
  }
  return out;
}

export function buildTmdbDetails(
  type: TmdbContentType,
  row: TmdbCacheRow,
  stored: StoredDetails | null,
): TmdbDetails {
  const summaryGenres = row.genreIds.map((id) => genreName(type, id)).filter((g): g is string => g !== null);
  const v2: DetailsV2 = stored ? pickDetailsV2(stored) : emptyDetailsV2();
  return {
    ...v2,
    status: 'enriched',
    tmdbId: row.tmdbId,
    title: row.title,
    overview: row.overview ?? stored?.overview ?? null,
    // Larger poster for the full-height detail header (fichas v2); lists stay at w342.
    posterUrl: tmdbImageUrl(row.posterPath, 'w500'),
    // Full size for the detail page only (spec 2026-12-12); lists stay at w1280.
    backdropUrl: tmdbImageUrl(row.backdropPath, 'original'),
    genres: stored && stored.genres.length > 0 ? stored.genres : summaryGenres,
    runtime: stored?.runtime ?? null,
    voteAverage: row.voteAverage,
    year: row.releaseYear,
    cast: stored?.cast ?? [],
    trailerKey: stored?.trailerKey ?? null,
  };
}
