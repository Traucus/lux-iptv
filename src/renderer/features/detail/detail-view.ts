import { displayYear, imageUrl } from '../../lib/catalog-view';
import type { CatalogItem, EnrichedCatalogItem, TmdbCastMember, TmdbDetails } from '../../../shared/types/ipc';
import { castAndCrew, detailInfoRows, movieMeta, seriesMeta, type InfoRow } from './detail-info';

export const NO_TMDB_NOTICE = 'Sin datos de TMDB para este título';
export const PENDING_TMDB_NOTICE = 'Buscando datos en TMDB…';
export const TMDB_ATTRIBUTION =
  'Datos e imágenes de TMDB. Este producto usa la API de TMDB pero no está avalado ni certificado por TMDB.';

export interface DetailView {
  title: string;
  tagline: string | null;
  meta: string[];
  overview: string | null;
  genres: string[];
  backdropUrl: string | null;
  posterUrl: string | null;
  /** "Reparto y equipo": cast, then directors or creators. */
  people: TmdbCastMember[];
  /** "Información" rows; missing values are left out. */
  info: InfoRow[];
  trailerKey: string | null;
  hasTmdb: boolean;
  notice: string | null;
}

export interface ProviderExtras {
  overview?: string | null;
  backdropUrl?: string | null;
  genres?: string[];
  /** Series: seasons and episodes the provider lists. */
  seasonCount?: number;
  episodeCount?: number;
}

/**
 * Merges the provider row with the TMDB details from main. Without TMDB data
 * it keeps the provider data and carries one notice; the group title is not
 * repeated anywhere in the page.
 */
export function buildDetailView(
  kind: 'movie' | 'series',
  item: CatalogItem,
  details: TmdbDetails | null | undefined,
  loading: boolean,
  extras: ProviderExtras = {},
): DetailView {
  const hasTmdb = details?.status === 'enriched';
  const tmdb = hasTmdb && details ? details : null;
  const year = tmdb?.year ?? displayYear(item);
  const meta =
    kind === 'movie'
      ? movieMeta({ tmdb, year })
      : seriesMeta({ tmdb, year, seasonCount: extras.seasonCount ?? 0, episodeCount: extras.episodeCount ?? 0 });
  const pending = loading || details?.status === 'pending';

  return {
    title: item.name,
    tagline: tmdb?.tagline?.trim() ? tmdb.tagline.trim() : null,
    meta,
    overview: tmdb?.overview ?? extras.overview ?? null,
    genres: tmdb?.genres.length ? tmdb.genres : (extras.genres ?? []),
    backdropUrl:
      imageUrl(tmdb?.backdropUrl) ??
      imageUrl(extras.backdropUrl) ??
      imageUrl(tmdb?.posterUrl) ??
      imageUrl(item.cover),
    posterUrl: imageUrl(tmdb?.posterUrl) ?? imageUrl(item.cover),
    people: castAndCrew(kind, tmdb),
    info: detailInfoRows(kind, tmdb),
    trailerKey: tmdb?.trailerKey ?? null,
    hasTmdb,
    notice: hasTmdb ? null : pending ? PENDING_TMDB_NOTICE : NO_TMDB_NOTICE,
  };
}

/**
 * Whether a detail page shows TMDB data: its own details, or a similar
 * title with TMDB art. The attribution line goes with it.
 */
export function showsTmdbData(hasTmdb: boolean, related: readonly EnrichedCatalogItem[]): boolean {
  return hasTmdb || related.some((item) => item.enrichmentStatus === 'enriched');
}
