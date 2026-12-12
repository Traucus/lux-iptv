import { setPosition } from './playback-resume';

/** At most one write per this many milliseconds during playback. */
export const THROTTLE_MS = 5000;
/**
 * A step between two position reports up to this many seconds counts as
 * played; a longer jump (or a step back) is a seek and does not.
 */
export const MAX_PLAY_STEP_S = 3;
/**
 * Leaving the player writes the last position only when it moved at least
 * this much from where the title opened: a peek leaves the saved row alone.
 */
export const MIN_LEAVE_MOVE_S = 10;

interface PendingWrite {
  key: string;
  type: string;
  id: number;
  position: number;
  duration: number;
  playedSeconds: number;
}

/** The title open in the player: where it started and what really played. */
interface Session {
  key: string;
  startPosition: number;
  lastPosition: number;
  playedSeconds: number;
}

/**
 * Throttled position writer of the player.
 *
 * - throttle(): call on every position report; writes at most once per 5 s.
 *   It also counts the seconds actually played since the title opened
 *   (small forward steps; seeks do not count) and hands them to
 *   setPosition, which keeps a watched mark until the person has played a
 *   minute or reached 90 % (see keepsWatchedMark in playback-resume).
 * - flush(): writes the latest position now (end of the file, error).
 * - leave(): call when the player unmounts. Cancels the timer, so nothing
 *   is written after the player is gone, and writes the latest position
 *   only when it moved meaningfully from where the title opened.
 * - cancel(): drops the pending write.
 */
export function createPositionThrottler() {
  let pending: PendingWrite | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let session: Session | null = null;

  function track(key: string, position: number): number {
    if (!session || session.key !== key) {
      session = { key, startPosition: position, lastPosition: position, playedSeconds: 0 };
      return 0;
    }
    const step = position - session.lastPosition;
    if (step > 0 && step <= MAX_PLAY_STEP_S) session.playedSeconds += step;
    session.lastPosition = position;
    return session.playedSeconds;
  }

  async function write(entry: PendingWrite, label: string): Promise<void> {
    try {
      await setPosition(entry.type, entry.id, entry.position, entry.duration, {
        playedSeconds: entry.playedSeconds,
      });
    } catch (err) {
      console.warn(`[playback-resume] ${label} write failed:`, err);
    }
  }

  function clearTimer(): void {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
  }

  function takePending(): PendingWrite | null {
    const entry = pending;
    pending = null;
    return entry;
  }

  function throttle(type: string, id: number, position: number, duration: number): void {
    const key = `${type}:${id}`;
    // Another title (next episode in the same player): the last position of
    // the previous one is not lost.
    if (pending && pending.key !== key) {
      clearTimer();
      const previous = takePending();
      if (previous) void write(previous, 'Switch');
    }
    const playedSeconds = track(key, position);
    pending = { key, type, id, position, duration, playedSeconds };
    if (timer) return;
    timer = setTimeout(() => {
      timer = null;
      const entry = takePending();
      if (entry) void write(entry, 'Throttled');
    }, THROTTLE_MS);
  }

  async function flush(): Promise<void> {
    clearTimer();
    const entry = takePending();
    if (entry) await write(entry, 'Flush');
  }

  async function leave(): Promise<void> {
    clearTimer();
    const entry = takePending();
    if (!entry) return;
    const start = session && session.key === entry.key ? session.startPosition : null;
    if (start != null && Math.abs(entry.position - start) < MIN_LEAVE_MOVE_S) return;
    await write(entry, 'Leave');
  }

  function cancel(): void {
    clearTimer();
    pending = null;
  }

  return { throttle, flush, leave, cancel };
}

export type PositionThrottler = ReturnType<typeof createPositionThrottler>;
