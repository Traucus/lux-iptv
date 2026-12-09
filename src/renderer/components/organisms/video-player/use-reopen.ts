import { useCallback, useRef } from 'react';
import { playContent } from './stream-format';
import type { PlaybackSource } from './types';

/**
 * Opens what plays again, with the remembered languages. Used after a cut.
 * `route` is what the person is asking to see: once it moves on, what was on
 * screen is never reopened over it.
 */
export function useReopen(source: Pick<PlaybackSource, 'type' | 'id'> | null, route: string) {
  const type = source?.type;
  const id = source?.id;
  const asked = useRef(route);
  asked.current = route;
  const loaded = useRef({ source, route });
  if (loaded.current.source !== source) loaded.current = { source, route };
  const openedFor = loaded.current.route;

  return useCallback(async (): Promise<boolean> => {
    // `route` is also a dependency so that attempts in course are abandoned.
    if (!type || !id || asked.current !== openedFor || route !== openedFor) return false;
    const result = await playContent(type, id, true);
    return !result.error;
  }, [type, id, route, openedFor]);
}
