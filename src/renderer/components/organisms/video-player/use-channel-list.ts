import { useCallback, useEffect, useRef, useState } from 'react';
import { createLuxAPI } from '../../../lib/api';

export type ChannelEntry = { id: number; name: string };

/** catalog:list accepts up to 1000 rows; no category holds more in practice. */
const CHANNELS_PER_GROUP = 1000;

async function loadGroup(groupTitle: string | null): Promise<ChannelEntry[]> {
  const result = await createLuxAPI().catalog.list({
    type: 'live',
    limit: CHANNELS_PER_GROUP,
    ...(groupTitle ? { groupTitle } : {}),
  });
  return (result.data?.items ?? []).map((item) => ({ id: item.id, name: item.name }));
}

/** Previous and next in the list, wrapping around. `null` when there is nowhere to go. */
export function neighbourIds(
  channels: ChannelEntry[],
  currentId: number,
): { previousId: number | null; nextId: number | null } {
  const index = channels.findIndex((channel) => channel.id === currentId);
  if (index < 0 || channels.length < 2) return { previousId: null, nextId: null };
  return {
    previousId: channels[(index - 1 + channels.length) % channels.length]?.id ?? null,
    nextId: channels[(index + 1) % channels.length]?.id ?? null,
  };
}

/**
 * The category of the channel that plays, its channels, and another category
 * the person may be browsing in the panel without stopping playback.
 */
export function useChannelList(liveId: number | null) {
  const [group, setGroup] = useState<string | null>(null);
  const [channels, setChannels] = useState<ChannelEntry[]>([]);
  const [groups, setGroups] = useState<string[]>([]);
  const [browseGroup, setBrowseGroupState] = useState<string | null>(null);
  const [browseChannels, setBrowseChannels] = useState<ChannelEntry[]>([]);

  useEffect(() => {
    if (liveId === null) return;
    let cancelled = false;
    void (async () => {
      try {
        const api = createLuxAPI().catalog;
        const item = await api.getById({ type: 'live', id: liveId });
        const title = item.data && 'groupTitle' in item.data ? item.data.groupTitle : null;
        const [list, allGroups] = await Promise.all([loadGroup(title), api.groups({ type: 'live' })]);
        if (cancelled) return;
        setGroup(title);
        setChannels(list);
        setGroups(allGroups.data ?? []);
        setBrowseGroupState(title);
        setBrowseChannels(list);
      } catch {
        // Without the catalog the player still plays; it just cannot switch.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [liveId]);

  // Only the last category asked for may fill the panel.
  const browseRequest = useRef(0);
  const setBrowseGroup = useCallback(
    async (title: string) => {
      const mine = ++browseRequest.current;
      setBrowseGroupState(title);
      if (title === group) {
        setBrowseChannels(channels);
        return;
      }
      const list = await loadGroup(title).catch(() => []);
      if (browseRequest.current === mine) setBrowseChannels(list);
    },
    [group, channels],
  );

  return {
    group,
    groups,
    browseGroup,
    browseChannels,
    setBrowseGroup,
    ...neighbourIds(channels, liveId ?? -1),
  };
}
