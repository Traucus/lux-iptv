import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { toPhysicalRect, type SurfaceRect } from '../../../features/player/player-chrome';
import { createLuxAPI } from '../../../lib/api';

const HIDDEN: SurfaceRect = { x: 0, y: 0, width: 0, height: 0, visible: false };

function measure(element: HTMLElement | null, visible: boolean): SurfaceRect {
  if (!element || !visible) return HIDDEN;
  const rect = toPhysicalRect(element.getBoundingClientRect(), window.devicePixelRatio || 1);
  return rect.width > 0 && rect.height > 0 ? { ...rect, visible: true } : HIDDEN;
}

function send(rect: SurfaceRect): void {
  try {
    void createLuxAPI().player.setSurface(rect);
  } catch {
    // Without the bridge (browser tests) there is no native surface to place.
  }
}

/** Calls back when the display scale changes, for example on another monitor. */
function watchScale(onChange: () => void): () => void {
  if (typeof window.matchMedia !== 'function') return () => undefined;
  let query: MediaQueryList | null = null;
  const stop = () => query?.removeEventListener?.('change', changed);
  function arm(): void {
    query = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    query.addEventListener?.('change', changed);
  }
  function changed(): void {
    stop();
    onChange();
    arm();
  }
  arm();
  return stop;
}

/**
 * Keeps the native video window over `ref`. It reports after every render and on
 * window, element and scale changes, and only when the rectangle differs.
 */
export function useVideoSurface(ref: RefObject<HTMLElement>, visible: boolean): void {
  const visibleRef = useRef(visible);
  visibleRef.current = visible;
  const sentRef = useRef<string | null>(null);

  const report = useCallback(() => {
    const rect = measure(ref.current, visibleRef.current);
    const key = JSON.stringify(rect);
    if (key === sentRef.current) return;
    sentRef.current = key;
    send(rect);
  }, [ref]);

  useLayoutEffect(report);

  useEffect(() => {
    window.addEventListener('resize', report);
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(report) : null;
    if (ref.current) observer?.observe(ref.current);
    const stopWatchingScale = watchScale(report);
    report();
    return () => {
      window.removeEventListener('resize', report);
      observer?.disconnect();
      stopWatchingScale();
      sentRef.current = null;
      send(HIDDEN);
    };
  }, [ref, report]);
}
