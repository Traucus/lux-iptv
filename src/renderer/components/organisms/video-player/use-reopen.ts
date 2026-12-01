import { useCallback } from 'react';
import { createLuxAPI } from '../../../lib/api';
import { readTrackLanguages } from './track-language';
import type { PlaybackSource } from './types';

/** Opens what plays again, with the remembered languages. Used after a cut. */
export function useReopen(source: Pick<PlaybackSource, 'type' | 'id'> | null) {
  const type = source?.type;
  const id = source?.id;
  return useCallback(async (): Promise<boolean> => {
    if (!type || !id) return false;
    const result = await createLuxAPI().player.play({ type, id, ...readTrackLanguages() });
    return !result.error;
  }, [type, id]);
}
