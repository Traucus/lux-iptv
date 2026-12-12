import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';
import { markWatchedMany, type WatchKey } from '../db/playback-resume';

export interface MarkWatchedInput {
  /** In play order: the last one becomes the most recent. */
  keys: readonly WatchKey[];
  watched: boolean;
  /**
   * A season or the whole series: moves Continuar to the last key. A single
   * episode or movie (false) never moves it. Defaults to more than one key.
   */
  bulk?: boolean;
}

/**
 * useMarkWatched — "Marcar como vista" for a movie, an episode, a season or
 * a whole series (every episode). Unmarking also clears the saved position.
 * Re-reads the positions afterwards so Continuar, ✓ and counters update.
 */
export function useMarkWatched(): UseMutationResult<void, Error, MarkWatchedInput> {
  const client = useQueryClient();
  return useMutation<void, Error, MarkWatchedInput>({
    mutationFn: ({ keys, watched, bulk }) => markWatchedMany(keys, watched, bulk ?? keys.length > 1),
    onSettled: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ['playback', 'positions'] }),
        client.invalidateQueries({ queryKey: ['catalog', 'continue-watching'] }),
      ]);
    },
  });
}
