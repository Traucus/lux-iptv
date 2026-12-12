import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { createLuxAPI } from '../lib/api';
import { pendingPoll } from './use-catalog';
import type { TmdbDetails } from '../../shared/types/ipc';

const api = createLuxAPI();

/**
 * useTmdbDetails — detail-page metadata resolved by main (backdrop, cast,
 * trailer…). Re-reads while main still has the title pending.
 * Query key: ['tmdb', 'details', type, id]
 */
export function useTmdbDetails(
  type: 'movie' | 'series' | null,
  id: number | null,
): UseQueryResult<TmdbDetails> {
  return useQuery<TmdbDetails>({
    queryKey: ['tmdb', 'details', type, id] as const,
    queryFn: async () => {
      if (!type || id == null) throw new Error('Content required');
      const result = await api.tmdb.details({ type, id });
      if (result.error) throw new Error(`${result.error.code}: ${result.error.message}`);
      return result.data;
    },
    enabled: type != null && id != null,
    retry: false,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return pendingPoll(query, status === 'pending', status ?? '');
    },
  });
}
