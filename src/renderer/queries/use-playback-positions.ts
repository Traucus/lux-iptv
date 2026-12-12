import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { listPositions, type StoredPosition as SavedPosition } from '../db/playback-resume';

/**
 * usePlaybackPositions — every saved position (`lux-playback`), keyed
 * `${type}:${id}`. Read again each time a screen mounts, so coming back
 * from the player shows the new progress. An unreadable store is empty.
 * Query key: ['playback', 'positions']
 */
export function usePlaybackPositions(): UseQueryResult<Map<string, SavedPosition>> {
  return useQuery<Map<string, SavedPosition>>({
    queryKey: ['playback', 'positions'] as const,
    queryFn: async () => {
      try {
        const rows = await listPositions();
        return new Map(rows.map((row) => [row.id, row]));
      } catch {
        return new Map();
      }
    },
    staleTime: 0,
    refetchOnMount: 'always',
    retry: false,
  });
}
