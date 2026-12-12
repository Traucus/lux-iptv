import { bannerImage } from '../../lib/catalog-view';
import type { EnrichedCatalogItem } from '../../../shared/types/ipc';

type Ranked = { item: EnrichedCatalogItem; position: number; list: number };

function compare(a: Ranked, b: Ranked): number {
  const dateA = a.item.providerAddedAt ?? null;
  const dateB = b.item.providerAddedAt ?? null;
  if (dateA != null && dateB != null) {
    if (dateA !== dateB) return dateB - dateA;
  } else if (dateA != null) {
    return -1;
  } else if (dateB != null) {
    return 1;
  }
  // Same date or both undated: alternate the two lists by their own order.
  return a.position - b.position || a.list - b.list;
}

/**
 * Banner candidates: movies and series mixed, newest provider date first.
 * Each list already comes newest first from main (date, then import order),
 * so undated rows alternate movie / series by their position. Only items
 * with an image qualify.
 */
export function pickFeatured(
  movies: readonly EnrichedCatalogItem[],
  series: readonly EnrichedCatalogItem[],
  count: number,
): EnrichedCatalogItem[] {
  const ranked: Ranked[] = [
    ...movies.filter((item) => bannerImage(item) != null).map((item, position) => ({ item, position, list: 0 })),
    ...series.filter((item) => bannerImage(item) != null).map((item, position) => ({ item, position, list: 1 })),
  ];
  return ranked.sort(compare).slice(0, count).map(({ item }) => item);
}
