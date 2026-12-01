import type { LibmpvEndFile } from './libmpv-binding.js';
import type { PlaybackEnd } from '../../shared/player-chrome.js';

/** mpv `end-file` reasons (client.h). Stop and redirect never reach here. */
const END_REASON_EOF = 0;
const END_REASON_ERROR = 4;

/** How long the content may wait for data, without a pause from the person, before it counts as cut. */
export const STALL_AFTER_MS = 15_000;

export function playbackEndFrom(end: LibmpvEndFile | undefined): PlaybackEnd {
  if (!end) return null;
  if (end.reason === END_REASON_EOF) return 'eof';
  if (end.reason === END_REASON_ERROR) return 'error';
  return null;
}

export type StallSample = {
  pause?: string | number;
  pausedForCache?: string | number;
  coreIdle?: string | number;
};

const isYes = (value: string | number | undefined): boolean => value === 'yes' || value === 1;

/**
 * Tells a cut stream from one that is merely buffering. Each `update` is one
 * reading of mpv; a wait counts only while it lasts without interruption.
 */
export function createStallTracker(now: () => number = Date.now) {
  let waitingSince: number | null = null;

  return {
    reset(): void {
      waitingSince = null;
    },
    update(sample: StallSample): boolean {
      const waiting = !isYes(sample.pause) && (isYes(sample.pausedForCache) || isYes(sample.coreIdle));
      if (!waiting) {
        waitingSince = null;
        return false;
      }
      const at = now();
      if (waitingSince === null) waitingSince = at;
      return at - waitingSince >= STALL_AFTER_MS;
    },
  };
}
