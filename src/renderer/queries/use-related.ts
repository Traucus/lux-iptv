import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { createLuxAPI } from '../lib/api';
import type { CatalogRelatedOutput } from '../../shared/types/ipc';

const api = createLuxAPI();

export const RELATED_LIMIT = 20;

/**
 * useRelated — titles like the open one ("Más como esta", "Series
 * parecidas"), chosen by main from shared TMDB genres or the provider
 * category. Query key: ['catalog', 'related', type, id]
 */
export function useRelated(
  type: 'movie' | 'series' | null,
  id: number | null,
): UseQueryResult<CatalogRelatedOutput> {
  return useQuery<CatalogRelatedOutput>({
    queryKey: ['catalog', 'related', type, id] as const,
    queryFn: async () => {
      if (!type || id == null) throw new Error('Content required');
      const result = await api.catalog.related({ type, id, limit: RELATED_LIMIT });
      if (result.error) throw new Error(`${result.error.code}: ${result.error.message}`);
      return result.data;
    },
    enabled: type != null && id != null,
    retry: false,
  });
}
