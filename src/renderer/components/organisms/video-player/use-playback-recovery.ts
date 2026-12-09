import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PlaybackEnd } from '../../../../shared/player-chrome';
import type { PlaybackSource } from './types';

/** Waits before each reconnect of a live channel. The first one is at once. */
export const RECONNECT_DELAYS_MS = [0, 4000, 8000] as const;
/** Cut again this soon after recovering: do not hammer the provider. */
export const CUT_AGAIN_MS = 30_000;
export const CUT_AGAIN_DELAY_MS = 2000;
/** About two status polls: replies sent before a reopen are ignored. */
export const RECOVERY_QUIET_MS = 2500;
/** A movie or episode that "ends" with this much left was cut. */
export const EARLY_END_MARGIN_S = 60;

export type Recovery =
  | { phase: 'idle' }
  | { phase: 'reconnecting'; attempt: number; total: number }
  /** Live channel that did not come back after every attempt. */
  | { phase: 'lost' }
  /** Movie or episode that did not come back after every attempt. */
  | { phase: 'cut' };

export type PlaybackHealth = {
  ended: PlaybackEnd;
  stalled: boolean;
  currentTime: number;
  duration: number;
};

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Turns the end or stall of a playback, or a failed open, into reopens. A movie
 * that finished leaves the player; after three failures a message offers Retry.
 */
export function usePlaybackRecovery({
  sourceType,
  onReopen,
  onSeek,
  onFinished,
  onRecovered,
}: {
  /** Playback runs again: a reopen always starts unpaused. */
  onRecovered?: () => void;
  sourceType: PlaybackSource['type'];
  /** Opens the same content again. Resolves to `true` when it plays. */
  onReopen?: () => Promise<boolean>;
  onSeek?: (time: number) => void;
  /** A movie or episode reached its end. */
  onFinished?: () => void;
}) {
  const [recovery, setRecovery] = useState<Recovery>({ phase: 'idle' });
  const busy = useRef(false);
  const lastTime = useRef(0);
  const lastDuration = useRef(0);
  /** Reopens spent on a movie since it last held for a while. */
  const used = useRef(0);
  // A status read before the reopen can arrive after it, still saying "ended".
  const quietUntil = useRef(0);
  const recoveredAt = useRef(Number.NEGATIVE_INFINITY);
  const recovered = useCallback(() => {
    busy.current = false;
    recoveredAt.current = Date.now();
    quietUntil.current = Date.now() + RECOVERY_QUIET_MS;
    setRecovery({ phase: 'idle' });
    onRecovered?.();
  }, [onRecovered]);
  // A new playback, or leaving, abandons any loop still waiting.
  const generation = useRef(0);

  useEffect(() => {
    generation.current += 1;
    busy.current = false;
    lastTime.current = 0;
    lastDuration.current = 0;
    used.current = 0;
    recoveredAt.current = Number.NEGATIVE_INFINITY;
    setRecovery({ phase: 'idle' });
  }, [sourceType, onReopen]);

  useEffect(
    () => () => {
      generation.current += 1;
    },
    [],
  );

  /**
   * Reopens, starting at attempt `from`. A movie or episode goes back to where it
   * was. Resolves to `false` when every attempt failed or it was abandoned.
   */
  const reconnect = useCallback(
    async (gaveUp: Recovery, from = 0): Promise<boolean> => {
      // One set of attempts at a time (a double click, a cut during a reopen).
      if (busy.current) return false;
      const mine = generation.current;
      const total = RECONNECT_DELAYS_MS.length;
      busy.current = true;
      const again = Date.now() - recoveredAt.current < CUT_AGAIN_MS;
      for (const [i, delay] of RECONNECT_DELAYS_MS.entries()) {
        if (i < from) continue;
        setRecovery({ phase: 'reconnecting', attempt: i + 1, total });
        await sleep(i === 0 && again ? CUT_AGAIN_DELAY_MS : delay);
        if (generation.current !== mine) return false;
        const ok = (await onReopen?.().catch(() => false)) ?? false;
        if (generation.current !== mine) return false;
        if (ok) {
          used.current = i + 1;
          if (sourceType !== 'live' && lastTime.current > 0) onSeek?.(lastTime.current);
          recovered();
          return true;
        }
      }
      busy.current = false;
      setRecovery(gaveUp);
      return false;
    },
    [sourceType, onReopen, onSeek, recovered],
  );
  const gaveUp = useMemo<Recovery>(
    () => ({ phase: sourceType === 'live' ? 'lost' : 'cut' }),
    [sourceType],
  );

  /** Right after a reopen: mpv may not have applied the seek yet. */
  const settling = useCallback(() => Date.now() < quietUntil.current, []);

  /** Whether an "end" now would be far from the real one. */
  const endedEarly = useCallback(
    () => lastDuration.current - lastTime.current > EARLY_END_MARGIN_S,
    [],
  );

  const report = useCallback(
    (health: PlaybackHealth) => {
      if (busy.current || recovery.phase !== 'idle' || Date.now() < quietUntil.current) return;
      if (health.ended === null && !health.stalled) {
        if (health.currentTime > 0) lastTime.current = health.currentTime;
        if (health.duration > 0) lastDuration.current = health.duration;
        return;
      }
      if (sourceType === 'live') {
        void reconnect(gaveUp);
        return;
      }
      if (health.ended === 'eof' && !endedEarly()) {
        onFinished?.();
        return;
      }
      // Cut again right after coming back: the same three attempts go on.
      const held = Date.now() - recoveredAt.current >= CUT_AGAIN_MS;
      void reconnect(gaveUp, held ? 0 : used.current);
    },
    [recovery.phase, sourceType, reconnect, gaveUp, onFinished, endedEarly],
  );

  /** Retry from the message runs the attempts again. */
  const retry = useCallback(async () => {
    await reconnect(gaveUp);
  }, [reconnect, gaveUp]);

  /** The content did not open: the caller shows its own message if this fails. */
  const retryOpen = useCallback(() => reconnect({ phase: 'idle' }), [reconnect]);

  /** Abandons the attempts in course. */
  const cancel = useCallback(() => {
    generation.current += 1;
    busy.current = false;
    setRecovery({ phase: 'idle' });
  }, []);

  /** Where the person jumped to, before any status confirms it. */
  const noteSeek = useCallback((time: number) => {
    lastTime.current = time;
  }, []);

  /**
   * Reopens because the person asked (another format). A channel that does not
   * come back must not stay black, unless they already left it.
   */
  const reopenOrRecover = useCallback(async (): Promise<boolean> => {
    const mine = generation.current;
    const ok = (await onReopen?.().catch(() => false)) ?? false;
    if (!ok && generation.current === mine) void reconnect(gaveUp);
    return ok;
  }, [onReopen, reconnect, gaveUp]);

  return {
    recovery,
    report,
    retry,
    retryOpen,
    cancel,
    noteSeek,
    endedEarly,
    settling,
    reopenOrRecover,
  };
}
