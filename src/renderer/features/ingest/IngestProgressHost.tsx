import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ProgressOverlay, type IngestCounts, type IngestPhase } from '../../components/molecules/ProgressOverlay';
import { createLuxAPI } from '../../lib/api';

const api = createLuxAPI();
const ZERO: IngestCounts = { live: 0, movies: 0, series: 0, radio: 0, total: 0 };

/** Set while IngestPage has its own overlay on screen. `jobId` is the attempt it presents. */
interface PageClaim {
  jobId: string | null;
}

let pageClaim: PageClaim | null = null;
const claimListeners = new Set<() => void>();

function publishClaim(next: PageClaim | null): void {
  pageClaim = next;
  for (const listener of claimListeners) listener();
}

function subscribeClaim(listener: () => void): () => void {
  claimListeners.add(listener);
  return () => {
    claimListeners.delete(listener);
  };
}

const readClaim = (): PageClaim | null => pageClaim;

/** Hides the app-level overlay until the returned release function runs. */
export function claimIngestOverlay(jobId: string | null): () => void {
  const claim: PageClaim = { jobId };
  publishClaim(claim);
  return () => {
    if (pageClaim === claim) publishClaim(null);
  };
}

function percentOf(phase: IngestPhase | null, counts: IngestCounts): number {
  if (phase === 'DONE') return 100;
  const total = counts.total || 1;
  const processed = counts.live + counts.movies + counts.series + counts.radio;
  return Math.min(99, Math.round((processed / total) * 100));
}

function progressText(payload: Record<string, unknown>): string | null {
  if (typeof payload.message === 'string') return payload.message;
  if (typeof payload.errorMessage === 'string') return payload.errorMessage;
  return null;
}

function jobIdOf(payload: Record<string, unknown>): string | null {
  return typeof payload.jobId === 'string' && payload.jobId.length > 0 ? payload.jobId : null;
}

function isRunning(phase: IngestPhase): boolean {
  return phase !== 'DONE' && phase !== 'ERROR' && phase !== 'CANCELLED';
}

/**
 * App-level ingest overlay. Home/list refresh starts a job without navigating
 * to Settings; this host still shows live counts until DONE.
 */
export function IngestProgressHost(): React.ReactElement | null {
  const queryClient = useQueryClient();
  const claim = useSyncExternalStore(subscribeClaim, readClaim);
  const [phase, setPhase] = useState<IngestPhase | null>(null);
  const [counts, setCounts] = useState<IngestCounts>(ZERO);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  const doneTimer = useRef<number | undefined>(undefined);

  const dismiss = useCallback((): void => {
    setPhase(null);
    setCounts(ZERO);
    setErrorMessage(null);
    setJobId(null);
  }, []);

  useEffect(() => {
    const unsubscribe = api.ingest.onProgress((p: Record<string, unknown>) => {
      const nextPhase = (p.phase as IngestPhase | undefined) ?? null;
      const nextCounts: IngestCounts = {
        live: (p.live as number) ?? 0,
        movies: (p.movies as number) ?? 0,
        series: (p.series as number) ?? 0,
        radio: (p.radio as number) ?? 0,
        total: (p.total as number) ?? 0,
      };
      // A pending dismissal belongs to the previous event, possibly to a previous attempt.
      window.clearTimeout(doneTimer.current);
      const nextJobId = jobIdOf(p);
      if (nextJobId) setJobId(nextJobId);
      setPhase(nextPhase);
      setCounts(nextCounts);
      if (nextPhase === 'ERROR') {
        setErrorMessage(progressText(p) ?? 'No se pudo cargar la lista');
      } else if (nextPhase === 'CANCELLED') {
        setErrorMessage(null);
      }
      if (nextPhase === 'PERSIST' || nextPhase === 'DONE') {
        void queryClient.invalidateQueries({ queryKey: ['catalog'] });
        void queryClient.invalidateQueries({ queryKey: ['catalog-grouped'] });
        void queryClient.invalidateQueries({ queryKey: ['catalog-groups'] });
        void queryClient.invalidateQueries({ queryKey: ['catalog-facets'] });
        // Favorites resolve to the current row by name: refresh them after a new list.
        void queryClient.invalidateQueries({ queryKey: ['favorites'] });
      }
      if (nextPhase === 'DONE') {
        doneTimer.current = window.setTimeout(dismiss, 2000);
      }
    });
    return () => {
      window.clearTimeout(doneTimer.current);
      unsubscribe();
    };
  }, [queryClient, dismiss]);

  const handledByPage =
    phase !== null && !isRunning(phase) && claim?.jobId != null && claim.jobId === jobId;

  // The page presented this outcome. Keeping it would reopen the dialog afterwards.
  useEffect(() => {
    if (handledByPage) dismiss();
  }, [handledByPage, dismiss]);

  // Never stack two dialogs. An attempt the page does not present waits underneath.
  if (!phase || claim !== null) return null;

  const requestCancel = (): void => {
    if (!jobId || !isRunning(phase)) return;
    void api.ingest.cancel({ jobId });
  };

  const terminal = phase === 'ERROR' || phase === 'CANCELLED';

  return (
    <ProgressOverlay
      phase={phase}
      percent={percentOf(phase, counts)}
      counts={counts}
      errorMessage={errorMessage}
      onCancel={terminal ? dismiss : isRunning(phase) && jobId ? requestCancel : undefined}
    />
  );
}

export default IngestProgressHost;
