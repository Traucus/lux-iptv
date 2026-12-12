import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { createLuxAPI } from '../../lib/api';
import { listPositions } from '../../db/playback-resume';
import { asEnriched } from '../../lib/catalog-view';
import { useCatalogList } from '../../queries/use-catalog';
import { useFavorites } from '../../queries/use-favorites';
import type { CatalogItem, EnrichedCatalogItem, FavoriteEntry } from '../../../shared/types/ipc';
import { pickFeatured } from './featured';

const api = createLuxAPI();

const ROW_LIMIT = 25;
const FEATURED_COUNT = 5;

export interface DashboardData {
  featured: EnrichedCatalogItem[];
  continueWatching: EnrichedCatalogItem[];
  liveChannels: EnrichedCatalogItem[];
  recentMovies: EnrichedCatalogItem[];
  recentSeries: EnrichedCatalogItem[];
  favorites: FavoriteEntry[];
  loading: boolean;
  error: Error | null;
}

async function loadContinueWatching(): Promise<EnrichedCatalogItem[]> {
  // A title marked as watched is not "in progress".
  const positions = (await listPositions()).filter(
    (row) => !row.watched && (row.id.startsWith('movie:') || row.id.startsWith('episode:')),
  );
  const items: EnrichedCatalogItem[] = [];
  for (const row of positions.slice(0, ROW_LIMIT)) {
    const separator = row.id.indexOf(':');
    const kind = row.id.slice(0, separator);
    const id = Number(row.id.slice(separator + 1));
    if ((kind !== 'movie' && kind !== 'episode') || !Number.isFinite(id)) continue;
    const res = await api.catalog.getById({ type: kind, id });
    if (res.data && 'id' in res.data) items.push(asEnriched(res.data as CatalogItem));
  }
  return items;
}

/**
 * useDashboardData — Inicio. Main returns items already merged with TMDB;
 * "recent" rows use the provider added date (sort 'recent'). The banner mixes
 * the newest movies and series that have an image.
 */
export function useDashboardData(): DashboardData {
  const continueWatching = useQuery({
    queryKey: ['catalog', 'continue-watching'] as const,
    queryFn: loadContinueWatching,
  });
  const live = useCatalogList('live', { limit: ROW_LIMIT });
  const movies = useCatalogList('movie', { limit: ROW_LIMIT, sort: 'recent' });
  const series = useCatalogList('series', { limit: ROW_LIMIT, sort: 'recent' });
  const favorites = useFavorites();

  const recentMovies = movies.data?.items;
  const recentSeries = series.data?.items;
  const featured = useMemo(
    () => pickFeatured(recentMovies ?? [], recentSeries ?? [], FEATURED_COUNT),
    [recentMovies, recentSeries],
  );

  const catalogQueries = [continueWatching, live, movies, series];
  const loading = catalogQueries.some((query) => query.isPending);
  const firstError = catalogQueries.find((query) => query.isError)?.error ?? null;

  return {
    featured,
    continueWatching: continueWatching.data ?? [],
    liveChannels: live.data?.items ?? [],
    recentMovies: recentMovies ?? [],
    recentSeries: recentSeries ?? [],
    favorites: favorites.data?.items ?? [],
    loading,
    error: firstError,
  };
}
