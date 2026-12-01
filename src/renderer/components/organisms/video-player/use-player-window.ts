import { useCallback, useEffect, useRef, useState } from 'react';
import { exclusiveFullscreenPayload } from '../../../features/player/player-chrome';
import { createLuxAPI } from '../../../lib/api';

function requestFullScreen(fullscreen: boolean): void {
  try {
    void createLuxAPI().player.setFullScreen(exclusiveFullscreenPayload(fullscreen));
  } catch {
    // Exclusive fullscreen is main-process only.
  }
}

/** Fullscreen, Escape, Back and whether a list is open over the player. */
export function usePlayerWindow(onBack?: () => void) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [listOpen, setListOpen] = useState(false);
  const listOpenRef = useRef(false);

  const setFullscreen = useCallback((next: boolean) => {
    setIsFullscreen(next);
    requestFullScreen(next);
  }, []);

  const handleListOpenChange = useCallback((open: boolean) => {
    listOpenRef.current = open;
    setListOpen(open);
  }, []);

  // A side panel also owns Escape, but it does not hide the video like a list.
  const panelOpenRef = useRef(false);
  const setPanelOpen = useCallback((open: boolean) => {
    panelOpenRef.current = open;
  }, []);

  const handleBack = useCallback(() => {
    setFullscreen(false);
    if (onBack) onBack();
    else window.history.back();
  }, [onBack, setFullscreen]);

  useEffect(() => {
    const onEscape = (event: KeyboardEvent) => {
      // With a list open, Escape belongs to the list.
      if (event.key === 'Escape' && !listOpenRef.current && !panelOpenRef.current) setFullscreen(false);
    };
    // Capture phase: this runs before the list closes itself on the same key.
    window.addEventListener('keydown', onEscape, true);
    return () => window.removeEventListener('keydown', onEscape, true);
  }, [setFullscreen]);

  return {
    isFullscreen,
    /** The window reports its real state, which can change outside the OSD. */
    syncFullscreen: setIsFullscreen,
    toggleFullscreen: () => setFullscreen(!isFullscreen),
    listOpen,
    handleListOpenChange,
    setPanelOpen,
    handleBack,
  };
}
