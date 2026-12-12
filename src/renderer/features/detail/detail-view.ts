import { displayYear, formatRuntimeMinutes, imageUrl } from '../../lib/catalog-view';
import type { CatalogItem, TmdbCastMember, TmdbDetails } from '../../../shared/types/ipc';

export const NO_TMDB_NOTICE = 'Sin datos de TMDB para este título';
export const PENDING_TMDB_NOTICE = 'Buscando datos en TMDB…';
export const TMDB_ATTRIBUTION =
  'Datos e imágenes de TMDB. Este producto usa la API de TMDB pero no está avalado ni certificado por TMDB.';

export interface DetailView {
  title: string;
  meta: string[];
  overview: string | null;
  genres: string[];
  backdropUrl: string | null;
  posterUrl: string | null;
  cast: TmdbCastMember[];
  trailerKey: string | null;
  hasTmdb: boolean;
  notice: string | null;
}

export interface ProviderExtras {
  overview?: string | null;
  backdropUrl?: string | null;
  genres?: string[];
  /** Extra meta entries after year/runtime/rating (e.g. "3 temporadas"). */
  meta?: string[];
}

/**
 * Merges the provider row with the TMDB details from main. Without TMDB data
 * it keeps the provider data and carries one notice; the group title is not
 * repeated anywhere in the page.
 */
export function buildDetailView(
  item: CatalogItem,
  details: TmdbDetails | null | undefined,
  loading: boolean,
  extras: ProviderExtras = {},
): DetailView {
  const hasTmdb = details?.status === 'enriched';
  const tmdb = hasTmdb ? details : null;
  const year = tmdb?.year ?? displayYear(item);
  const runtime = formatRuntimeMinutes(tmdb?.runtime);
  const meta = [
    year ? String(year) : null,
    runtime,
    tmdb?.voteAverage != null ? `★ ${tmdb.voteAverage.toFixed(1)}` : null,
    ...(extras.meta ?? []),
  ].filter((entry): entry is string => Boolean(entry));
  const pending = loading || details?.status === 'pending';

  return {
    title: item.name,
    meta,
    overview: tmdb?.overview ?? extras.overview ?? null,
    genres: tmdb?.genres.length ? tmdb.genres : (extras.genres ?? []),
    backdropUrl:
      imageUrl(tmdb?.backdropUrl) ??
      imageUrl(extras.backdropUrl) ??
      imageUrl(tmdb?.posterUrl) ??
      imageUrl(item.cover),
    posterUrl: imageUrl(tmdb?.posterUrl) ?? imageUrl(item.cover),
    cast: tmdb?.cast ?? [],
    trailerKey: tmdb?.trailerKey ?? null,
    hasTmdb,
    notice: hasTmdb ? null : pending ? PENDING_TMDB_NOTICE : NO_TMDB_NOTICE,
  };
}
