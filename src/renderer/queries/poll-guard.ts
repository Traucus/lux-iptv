/**
 * Polling with a safety cap. Main enriches in the background, so the UI reads
 * again while something is pending, but it must never poll forever: it stops
 * when the pending state has not changed for `idleMs`, or after `maxMs` of
 * continuous polling. Once stopped it stays stopped until a read (from an
 * outside refetch) brings different data; a non-pending read resets it.
 */
export interface PollGuardOptions {
  intervalMs: number;
  idleMs: number;
  maxMs: number;
  now?: () => number;
}

type Entry = { signature: string; changedAt: number; startedAt: number; stopped: boolean };

export type PollDecision = (key: object, pending: boolean, signature: string) => number | false;

export function createPollGuard({ intervalMs, idleMs, maxMs, now = Date.now }: PollGuardOptions): PollDecision {
  const entries = new WeakMap<object, Entry>();
  return (key, pending, signature) => {
    if (!pending) {
      entries.delete(key);
      return false;
    }
    const time = now();
    const entry = entries.get(key);
    if (!entry) {
      entries.set(key, { signature, changedAt: time, startedAt: time, stopped: false });
      return intervalMs;
    }
    if (entry.signature !== signature) {
      entry.signature = signature;
      entry.changedAt = time;
      if (entry.stopped) {
        entry.stopped = false;
        entry.startedAt = time;
      }
    }
    if (entry.stopped) return false;
    if (time - entry.changedAt >= idleMs || time - entry.startedAt >= maxMs) {
      entry.stopped = true;
      return false;
    }
    return intervalMs;
  };
}
