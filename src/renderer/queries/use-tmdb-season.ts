import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { createLuxAPI } from '../lib/api';
import { pendingPoll } from './use-catalog';
import type { TmdbSeasonDetails } from '../../shared/types/ipc';

const api = createLuxAPI();

/**
 * useTmdbSeason — one season as main resolves it from TMDB (names, stills,
 * runtimes, overview and cast). `seriesId` is the catalog id. An error or a
 * series without TMDB data leaves the page with the provider data.
 * Query key: ['tmdb', 'season', seriesId, season]
 */
export function useTmdbSeason(seriesId: number | null, season: number | null): UseQueryResult<TmdbSeasonDetails> {
  return useQuery<TmdbSeasonDetails>({
    queryKey: ['tmdb', 'season', seriesId, season] as const,
    queryFn: async () => {
      if (seriesId == null || season == null) throw new Error('Season required');
      const result = await api.tmdb.season({ seriesId, season });
      if (result.error) throw new Error(`${result.error.code}: ${result.error.message}`);
      return result.data;
    },
    enabled: seriesId != null && season != null,
    retry: false,
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      return pendingPoll(query, status === 'pending', status ?? '');
    },
  });
}
