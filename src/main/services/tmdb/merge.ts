import type {
  CatalogEnrichmentStatus,
  CatalogItem,
  EnrichedCatalogItem,
} from '../../../shared/types/ipc.js';
import type { TmdbCacheRow } from './cache.js';
import { genreNames, tmdbImageUrl, type TmdbContentType } from './genres.js';

/** Catalog item with no TMDB data (live channels, pending, not found, errors). */
export function withoutEnrichment(item: CatalogItem, status: CatalogEnrichmentStatus): EnrichedCatalogItem {
  return {
    ...item,
    year: item.year ?? item.titleYear ?? null,
    enrichmentStatus: status,
    overview: null,
    posterUrl: item.cover,
    backdropUrl: null,
    voteAverage: null,
    runtime: null,
    genres: [],
  };
}

function runtimeFromDetails(detailsJson: string | null): number | null {
  if (!detailsJson) return null;
  try {
    const parsed: unknown = JSON.parse(detailsJson);
    if (parsed && typeof parsed === 'object' && 'runtime' in parsed) {
      const runtime = (parsed as { runtime: unknown }).runtime;
      return typeof runtime === 'number' && runtime > 0 ? runtime : null;
    }
  } catch {
    return null;
  }
  return null;
}

/** Merges a matched cache row into the catalog item. */
export function withEnrichment(item: CatalogItem, type: TmdbContentType, row: TmdbCacheRow): EnrichedCatalogItem {
  return {
    ...item,
    year: item.year ?? item.titleYear ?? row.releaseYear,
    enrichmentStatus: 'enriched',
    overview: row.overview,
    posterUrl: tmdbImageUrl(row.posterPath, 'w342') ?? item.cover,
    backdropUrl: tmdbImageUrl(row.backdropPath, 'w1280'),
    voteAverage: row.voteAverage,
    runtime: runtimeFromDetails(row.detailsJson),
    genres: genreNames(type, row.genreIds),
  };
}
