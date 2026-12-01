import { useCallback, useEffect, useState } from 'react';
import type { SidePanel } from './side-panel';
import { useChannelList } from './use-channel-list';

/**
 * The side panel (Channels or Info), channel switching and the Up/Down keys.
 * `liveId` is `null` for movies and episodes, which only get Info.
 */
export function usePlayerPanels({
  liveId,
  onSelectChannel,
  setPanelOpen,
  listOpen = false,
}: {
  liveId: number | null;
  /** An audio, subtitle or aspect list is open over the player. */
  listOpen?: boolean;
  onSelectChannel?: (id: number) => void;
  /** Tells the window hook that Escape belongs to the panel. */
  setPanelOpen: (open: boolean) => void;
}) {
  const [panel, setPanel] = useState<SidePanel>(null);
  const channels = useChannelList(liveId);

  useEffect(() => {
    setPanelOpen(panel !== null);
  }, [panel, setPanelOpen]);

  const togglePanel = useCallback(
    (next: Exclude<SidePanel, null>) => setPanel((current) => (current === next ? null : next)),
    [],
  );
  const closePanel = useCallback(() => setPanel(null), []);

  const selectChannel = useCallback(
    (id: number) => {
      if (id !== liveId) onSelectChannel?.(id);
    },
    [liveId, onSelectChannel],
  );

  const { previousId, nextId } = channels;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && panel !== null) {
        setPanel(null);
        return;
      }
      // Inside the panel, an open list or a form field, the arrows belong there.
      if (liveId === null || panel !== null || listOpen) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest?.('input, select, textarea, [role="listbox"], [role="dialog"]')) return;
      if (event.key === 'ArrowUp' && previousId !== null) {
        event.preventDefault();
        selectChannel(previousId);
      } else if (event.key === 'ArrowDown' && nextId !== null) {
        event.preventDefault();
        selectChannel(nextId);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [liveId, panel, listOpen, previousId, nextId, selectChannel]);

  return { panel, togglePanel, closePanel, selectChannel, channels };
}
