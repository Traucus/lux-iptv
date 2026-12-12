import type { CatalogItem, EnrichedCatalogItem } from '../../shared/types/ipc';
import type { MoviePosterData } from '../components/molecules/MoviePosterCard';
import type { SeriesPosterData } from '../components/molecules/SeriesPosterCard';

/**
 * A plain catalog row (getById, continue watching) seen as an enriched item
 * with no TMDB data. Items from catalog:list/grouped already come enriched.
 */
export function asEnriched(item: CatalogItem | EnrichedCatalogItem): EnrichedCatalogItem {
  if ('enrichmentStatus' in item) return item;
  return {
    ...item,
    enrichmentStatus: 'not_found',
    overview: null,
    posterUrl: null,
    backdropUrl: null,
    voteAverage: null,
    runtime: null,
    genres: [],
  };
}

/** An image URL, or null when missing, empty or blank (providers send ''). */
export function imageUrl(value: string | null | undefined): string | null {
  return value && value.trim() ? value : null;
}

/** Card art: TMDB poster, then the provider cover. */
export function posterImage(item: CatalogItem & { posterUrl?: string | null }): string | null {
  return imageUrl(item.posterUrl) ?? imageUrl(item.cover);
}

export function displayYear(item: CatalogItem): number | null {
  return item.titleYear ?? item.year ?? null;
}

export function toMoviePoster(item: EnrichedCatalogItem): MoviePosterData {
  return {
    id: item.id,
    name: item.name,
    year: displayYear(item),
    posterPath: posterImage(item),
    enriched: item.enrichmentStatus === 'enriched',
  };
}

export function toSeriesPoster(item: EnrichedCatalogItem): SeriesPosterData {
  return {
    id: item.id,
    name: item.name,
    year: displayYear(item),
    posterPath: posterImage(item),
    enriched: item.enrichmentStatus === 'enriched',
  };
}

/** Best image for a banner: TMDB backdrop, then TMDB poster, then the provider cover. */
export function bannerImage(item: EnrichedCatalogItem): string | null {
  return imageUrl(item.backdropUrl) ?? posterImage(item);
}

/** "2 h 22 min", "45 min". Null for missing or non-positive values. */
export function formatRuntimeMinutes(minutes: number | null | undefined): string | null {
  if (minutes == null || !Number.isFinite(minutes) || minutes <= 0) return null;
  const hours = Math.floor(minutes / 60);
  const rest = Math.round(minutes % 60);
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}
