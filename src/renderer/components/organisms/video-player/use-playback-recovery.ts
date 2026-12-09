import { useCallback, useEffect, useRef, useState } from 'react';
import type { PlaybackEnd } from '../../../../shared/player-chrome';
import type { PlaybackSource } from './types';

/** Waits before each reconnect of a live channel. The first one is at once. */
export const RECONNECT_DELAYS_MS = [0, 4000, 8000] as const;
/** Cut again this soon after recovering: do not hammer the provider. */
export const CUT_AGAIN_MS = 30_000;
export const CUT_AGAIN_DELAY_MS = 2000;
/** About two status polls: replies sent before a reopen are ignored. */
export const RECOVERY_QUIET_MS = 2500;

export type Recovery =
  | { phase: 'idle' }
  | { phase: 'reconnecting'; attempt: number; total: number }
  /** Live channel that did not come back after every attempt. */
  | { phase: 'lost' }
  /** Movie or episode cut by an error or a long wait. */
  | { phase: 'cut' };

export type PlaybackHealth = { ended: PlaybackEnd; stalled: boolean; currentTime: number };

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Turns the end or stall of a playback into a reconnect (live), an exit (a
 * movie that finished) or a message with Retry (anything else).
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
    recoveredAt.current = Number.NEGATIVE_INFINITY;
    setRecovery({ phase: 'idle' });
  }, [sourceType, onReopen]);

  useEffect(
    () => () => {
      generation.current += 1;
    },
    [],
  );

  const reconnectLive = useCallback(async () => {
    const mine = generation.current;
    busy.current = true;
    const again = Date.now() - recoveredAt.current < CUT_AGAIN_MS;
    for (const [i, delay] of RECONNECT_DELAYS_MS.entries()) {
      setRecovery({ phase: 'reconnecting', attempt: i + 1, total: RECONNECT_DELAYS_MS.length });
      await sleep(i === 0 && again ? CUT_AGAIN_DELAY_MS : delay);
      if (generation.current !== mine) return;
      const ok = (await onReopen?.().catch(() => false)) ?? false;
      if (generation.current !== mine) return;
      if (ok) {
        recovered();
        return;
      }
    }
    busy.current = false;
    setRecovery({ phase: 'lost' });
  }, [onReopen, recovered]);

  const report = useCallback(
    (health: PlaybackHealth) => {
      if (busy.current || recovery.phase !== 'idle' || Date.now() < quietUntil.current) return;
      if (health.ended === null && !health.stalled) {
        if (health.currentTime > 0) lastTime.current = health.currentTime;
        return;
      }
      if (sourceType === 'live') {
        void reconnectLive();
      } else if (health.ended === 'eof') {
        onFinished?.();
      } else {
        setRecovery({ phase: 'cut' });
      }
    },
    [recovery.phase, sourceType, reconnectLive, onFinished],
  );

  /** Retry from the message: live runs the reconnect again, VOD reopens where it was. */
  const retry = useCallback(async () => {
    if (sourceType === 'live') {
      await reconnectLive();
      return;
    }
    const mine = generation.current;
    busy.current = true;
    setRecovery({ phase: 'reconnecting', attempt: 1, total: 1 });
    const ok = (await onReopen?.().catch(() => false)) ?? false;
    if (generation.current !== mine) return;
    if (ok) {
      if (lastTime.current > 0) onSeek?.(lastTime.current);
      recovered();
    } else {
      busy.current = false;
      setRecovery({ phase: 'cut' });
    }
  }, [sourceType, reconnectLive, onReopen, onSeek, recovered]);

  /**
   * Reopens because the person asked (another format). A channel that does not
   * come back must not stay black, unless they already left it.
   */
  const reopenOrRecover = useCallback(async (): Promise<boolean> => {
    const mine = generation.current;
    const ok = (await onReopen?.().catch(() => false)) ?? false;
    if (!ok && generation.current === mine) void reconnectLive();
    return ok;
  }, [onReopen, reconnectLive]);

  return { recovery, report, retry, reopenOrRecover };
}
