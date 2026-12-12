import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { CredentialsForm, type CredentialsFormValue, validateCredentials } from './CredentialsForm';
import { IngestOverlay } from './IngestOverlay';
import { claimIngestOverlay } from './IngestProgressHost';
import { SourceVaultCard } from './SourceVaultCard';
import { TmdbKeyOnboarding } from './TmdbKeyOnboarding';
import { useStartIngest, useCancelIngest, useIngestProgress } from '../../queries/use-ingest';
import { useSourceSummary } from '../../queries/use-source';
import { createLuxAPI } from '../../lib/api';
import type { CredentialSource } from '../../components/molecules/CredentialFormTabs';

const api = createLuxAPI();

const INITIAL_FORM: CredentialsFormValue = {
  source: 'm3u',
  server: '',
  username: '',
  password: '',
  url: '',
  listName: '',
};

type IngestPhaseName =
  | 'FETCH'
  | 'FETCH_LIVE'
  | 'FETCH_VOD'
  | 'FETCH_SERIES'
  | 'ITEMS'
  | 'CLASSIFY'
  | 'PERSIST'
  | 'DONE'
  | 'ERROR'
  | 'CANCELLED';

interface ProgressState {
  phase: IngestPhaseName | null;
  percent: number;
  counts: { live: number; movies: number; series: number; radio: number; total: number };
  errorMessage: string | null;
  jobId: string | null;
}

function eventText(payload: Record<string, unknown>): string | null {
  if (typeof payload.message === 'string') return payload.message;
  if (typeof payload.errorMessage === 'string') return payload.errorMessage;
  return null;
}

const ZERO_COUNTS = { live: 0, movies: 0, series: 0, radio: 0, total: 0 };
const INGEST_FAILED = 'No se pudo cargar la lista';

/**
 * IngestPage — Ajustes: configured card vs blank first-run/replace form.
 * Overlay stays page-local in this slice; first-run DONE navigates Home.
 */
export function IngestPage(): React.ReactElement {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<CredentialsFormValue>(INITIAL_FORM);
  const [replacing, setReplacing] = useState(false);
  const [progress, setProgress] = useState<ProgressState>({
    phase: null,
    percent: 0,
    counts: ZERO_COUNTS,
    errorMessage: null,
    jobId: null,
  });
  const [showOverlay, setShowOverlay] = useState(false);

  const startIngest = useStartIngest();
  const cancelIngest = useCancelIngest();
  const { data: summary } = useSourceSummary();

  const jobId = progress.jobId;
  const { data: progressData } = useIngestProgress(jobId);
  const showCard = Boolean(summary?.configured) && !replacing;

  // Listen for IPC progress events to keep the overlay in sync.
  // The orchestrator sends flat { phase, live, movies, series, radio, total }
  // — we reconstruct the counts object here.
  useEffect(() => {
    const unsubscribe = api.ingest.onProgress((p: Record<string, unknown>) => {
      const nextPhase = (p.phase as ProgressState['phase']) ?? null;
      const text = eventText(p);
      const eventJobId = typeof p.jobId === 'string' ? p.jobId : null;
      setProgress((prev) => {
        // Attempts this page did not start belong to the app-level overlay. Polling covers
        // any own event that arrives before the jobId is stored.
        if (eventJobId && eventJobId !== prev.jobId) return prev;
        return {
          ...prev,
          phase: nextPhase ?? prev.phase,
          percent: typeof p.percent === 'number' ? p.percent : prev.percent,
          counts: {
            live: typeof p.live === 'number' ? p.live : prev.counts.live,
            movies: typeof p.movies === 'number' ? p.movies : prev.counts.movies,
            series: typeof p.series === 'number' ? p.series : prev.counts.series,
            radio: typeof p.radio === 'number' ? p.radio : prev.counts.radio,
            total: typeof p.total === 'number' ? p.total : prev.counts.total,
          },
          errorMessage: nextPhase === 'ERROR' ? (text ?? INGEST_FAILED) : nextPhase === 'CANCELLED' ? null : prev.errorMessage,
        };
      });
    });
    return unsubscribe;
  }, []);

  // Forward polled progress into local state.
  useEffect(() => {
    if (!progressData) return;
    const nextPhase = (progressData.phase as ProgressState['phase']) ?? null;
    setProgress((prev) => ({
      ...prev,
      phase: nextPhase ?? prev.phase,
      percent: progressData.percent,
      counts: progressData.counts,
      errorMessage: nextPhase === 'ERROR'
        ? (progressData.message ?? prev.errorMessage ?? INGEST_FAILED)
        : nextPhase === 'CANCELLED' ? null : prev.errorMessage,
    }));
  }, [progressData]);

  const overlayVisible = showOverlay && progress.phase !== null;
  useEffect(
    () => (overlayVisible ? claimIngestOverlay(progress.jobId) : undefined),
    [overlayVisible, progress.jobId],
  );

  // On mutation success, mark jobId + show overlay.
  useEffect(() => {
    if (startIngest.data?.jobId) {
      setProgress((prev) => ({ ...prev, jobId: startIngest.data!.jobId, phase: 'FETCH' }));
      setShowOverlay(true);
    }
  }, [startIngest.data]);

  // On mutation error, surface error in overlay.
  useEffect(() => {
    if (startIngest.error) {
      setProgress((prev) => ({
        ...prev,
        phase: 'ERROR',
        errorMessage: startIngest.error?.message ?? INGEST_FAILED,
      }));
      setShowOverlay(true);
    }
  }, [startIngest.error]);

  // Persist after DONE. First-run navigates Home; replace stays on S2 and shows the card.
  useEffect(() => {
    if (progress.phase === 'DONE' && showOverlay) {
      api.config.saveCredentials({
        source: form.source,
        server: form.server,
        username: form.username,
        password: form.password,
        listName: form.listName,
        url: form.url,
      }).catch(() => { /* best-effort */ });
      const stayOnVault = replacing;
      void queryClient.invalidateQueries({ queryKey: ['catalog'] });
      void queryClient.invalidateQueries({ queryKey: ['catalog-grouped'] });
      void queryClient.invalidateQueries({ queryKey: ['catalog-groups'] });
      void queryClient.invalidateQueries({ queryKey: ['catalog-facets'] });
      void queryClient.invalidateQueries({ queryKey: ['favorites'] });
      const timer = window.setTimeout(() => {
        setShowOverlay(false);
        if (stayOnVault) {
          setReplacing(false);
          void queryClient.invalidateQueries({ queryKey: ['config'] });
        } else {
          navigate('/');
        }
      }, 2000);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [progress.phase, showOverlay, navigate, form, replacing, queryClient]);

  const handleReplaceSource = (): void => {
    setReplacing(true);
    setForm(INITIAL_FORM);
  };

  const handleSourceChange = (source: CredentialSource): void => {
    setForm((prev) => ({ ...prev, source }));
  };

  const handleSubmit = (): void => {
    const errors = validateCredentials(form);
    if (Object.keys(errors).length > 0) return;
    startIngest.mutate({
      source: form.source,
      listName: form.listName,
      credentials: form.source === 'xtream' && form.server && form.username && form.password
        ? { server: form.server, username: form.username, password: form.password }
        : undefined,
      url: form.source === 'm3u' ? form.url : undefined,
    });
  };

  const handleCancel = (): void => {
    const jobId = progress.jobId ?? startIngest.data?.jobId;
    if (jobId) {
      cancelIngest.mutate({ jobId });
    }
  };

  const handleDismiss = (): void => {
    setShowOverlay(false);
    setProgress({ phase: null, percent: 0, counts: ZERO_COUNTS, errorMessage: null, jobId: null });
  };

  const handleRetry = (): void => {
    handleDismiss();
    handleSubmit();
  };

  return (
    <div className="flex flex-col items-center justify-center min-h-full py-6">
        <div className="w-full max-w-2xl p-8 rounded-2xl glass-heavy shadow-glass-lg">
          {showCard ? (
            <SourceVaultCard
              listName={summary?.listName ?? 'Fuente guardada'}
              source={summary?.source ?? 'xtream'}
              host={summary?.host}
              onReplace={handleReplaceSource}
            />
          ) : (
            <>
              <div className="flex flex-col gap-2 mb-8">
                <h1 className="text-display-sm font-bold text-white">Agrega tu fuente IPTV</h1>
                <p className="text-gray-400">
                  Elige Xtream Codes API o pega la URL de una lista M3U para empezar.
                </p>
              </div>
              <CredentialsForm
                source={form.source}
                onSourceChange={handleSourceChange}
                value={form}
                onChange={setForm}
                onSubmit={handleSubmit}
                submitting={startIngest.isPending}
              />
            </>
          )}
          <TmdbKeyOnboarding />
        </div>

        {showOverlay && progress.phase ? (
          <IngestOverlay
            phase={progress.phase}
            percent={progress.percent}
            counts={progress.counts}
            errorMessage={progress.errorMessage}
            onRetry={progress.phase === 'ERROR' ? handleRetry : undefined}
            onCancel={
              progress.phase === 'ERROR' || progress.phase === 'CANCELLED'
                ? handleDismiss
                : progress.phase === 'DONE'
                  ? undefined
                  : handleCancel
            }
          />
        ) : null}
    </div>
  );
}

export default IngestPage;
