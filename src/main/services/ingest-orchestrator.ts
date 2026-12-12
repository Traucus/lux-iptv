import { Worker } from 'worker_threads';
import { randomUUID } from 'crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
import type { BrowserWindow } from 'electron';
import type { IngestStartInput } from '../../shared/types/ipc.js';
import type { IngestCancelledMessage, IngestDoneMessage, IngestWorkerMessage } from '../../shared/types/ingest.js';
import type { SqlJsCompatDb } from '../db/sqljs-adapter.js';

interface JobProgress {
  phase: string;
  live: number;
  movies: number;
  series: number;
  radio: number;
  total: number;
  message?: string;
}

interface JobState {
  jobId: string;
  status: 'running' | 'done' | 'error' | 'cancelled';
  startedAt: number;
  progress: JobProgress;
  worker: Worker | null;
}

interface WorkerInput {
  jobId: string;
  source: 'xtream' | 'm3u';
  url?: string;
  credentials?: { server: string; username: string; password: string };
  dbPath: string;
}

interface ProgressPayload {
  jobId: string;
  phase: string;
  live: number;
  movies: number;
  series: number;
  radio: number;
  total: number;
  message?: string;
  errorMessage?: string;
}

/**
 * Resolves the path to the compiled ingest-worker file.
 * - Production: dist/main/workers/ingest-worker.js
 * - Tests: source .ts, which Vitest can load. Override with setWorkerPath.
 */
function resolveDefaultWorkerPath(): string {
  if (__dirname.includes('dist') || __dirname.includes('node_modules')) {
    return join(__dirname, '..', 'workers', 'ingest-worker.js');
  }
  return join(__dirname, '..', 'workers', 'ingest-worker.ts');
}

/** Provider text can repeat credentials: response bodies and URLs never reach the renderer. */
function publicFailureMessage(message: string): string {
  return message
    .replace(/^(HTTP_\d{3}|PARSE_ERROR: Response is not JSON)[\s\S]*/, '$1')
    // To the end of the text: a password with spaces would survive a stop at whitespace.
    .replace(/[a-z][a-z0-9+.-]*:\/\/[\s\S]*/i, '[url]')
    .replace(/\b(username|password|token)=[^&]*/gi, '$1=[hidden]');
}

function countsOf(counts: IngestDoneMessage['counts']): JobProgress {
  return {
    phase: 'DONE',
    live: counts.live,
    movies: counts.movies,
    series: counts.series,
    radio: counts.radio,
    total: counts.total,
  };
}

/** Told when an ingest starts and when it ends, whatever the outcome (TMDB pauses meanwhile). */
export interface IngestLifecycleListener {
  onIngestStarted(): void;
  onIngestFinished(outcome: 'done' | 'cancelled' | 'error'): void;
}

export class IngestOrchestrator {
  private static workerPath: string = resolveDefaultWorkerPath();
  private static dbPath: string | undefined = undefined;

  static setWorkerPath(path: string): void {
    IngestOrchestrator.workerPath = path;
  }

  static setDbPath(dbPath: string | undefined): void {
    IngestOrchestrator.dbPath = dbPath;
  }

  private currentJob: JobState | null = null;
  private settling: Promise<void> | null = null;
  private readonly mainWindow: BrowserWindow;
  private db: SqlJsCompatDb | null = null;
  private lastPersistReloadAt = 0;

  constructor(mainWindow: BrowserWindow) {
    this.mainWindow = mainWindow;
  }

  setDb(db: SqlJsCompatDb): void {
    this.db = db;
  }

  private lifecycle: IngestLifecycleListener | null = null;

  setLifecycleListener(listener: IngestLifecycleListener | null): void {
    this.lifecycle = listener;
  }

  private notifyLifecycle(outcome: 'done' | 'cancelled' | 'error' | 'started'): void {
    try {
      if (outcome === 'started') this.lifecycle?.onIngestStarted();
      else this.lifecycle?.onIngestFinished(outcome);
    } catch (err) {
      console.error('[ingest] lifecycle listener failed', err);
    }
  }

  start(input: IngestStartInput): { jobId: string } {
    if (this.currentJob?.worker || this.settling) {
      throw new Error('INGEST_IN_PROGRESS: Another ingestion is already running');
    }
    if (input.source === 'xtream' && !input.credentials) {
      throw new Error('INVALID_INPUT: Xtream source requires credentials');
    }
    if (input.source === 'm3u' && !input.url) {
      throw new Error('INVALID_INPUT: M3U source requires url');
    }

    const jobId = randomUUID();
    const workerInput: WorkerInput = {
      jobId,
      source: input.source,
      url: input.url,
      credentials: input.credentials,
      dbPath: IngestOrchestrator.dbPath ?? '',
    };

    let worker: Worker;
    try {
      worker = new Worker(IngestOrchestrator.workerPath, { workerData: workerInput });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to spawn ingest worker';
      this.mainWindow.webContents.send('ingest:error', {
        jobId,
        code: 'INTERNAL',
        message,
        retryable: false,
      });
      throw err;
    }

    this.lastPersistReloadAt = 0;
    this.currentJob = {
      jobId,
      status: 'running',
      startedAt: Date.now(),
      progress: { phase: 'INIT', live: 0, movies: 0, series: 0, radio: 0, total: 0 },
      worker,
    };
    this.bindWorker(worker);
    this.notifyLifecycle('started');
    worker.postMessage({ type: 'START' });
    return { jobId };
  }

  cancel(jobId: string): void {
    if (!this.currentJob || this.currentJob.jobId !== jobId || !this.currentJob.worker) {
      throw new Error(`Job ${jobId} not found`);
    }
    this.currentJob.worker.postMessage({ type: 'CANCEL' });
  }

  getProgress(jobId: string): {
    jobId: string;
    phase: string;
    live: number;
    movies: number;
    series: number;
    radio: number;
    total: number;
    message?: string;
  } | null {
    if (!this.currentJob || this.currentJob.jobId !== jobId) return null;
    const { phase, live, movies, series, radio, total, message } = this.currentJob.progress;
    return {
      jobId,
      phase,
      live,
      movies,
      series,
      radio,
      total,
      ...(message ? { message } : {}),
    };
  }

  private bindWorker(worker: Worker): void {
    worker.on('message', (msg: IngestWorkerMessage) => {
      if (!this.owns(worker, msg.jobId)) return;
      switch (msg.type) {
        case 'LOG':
          console.log(`[ingest:${msg.jobId}] ${msg.message}`);
          break;
        case 'PROGRESS':
          this.onProgress(msg);
          break;
        case 'DONE':
          if (msg.counts.aborted) this.markCancelled(worker, msg);
          else this.markDone(worker, msg);
          break;
        case 'CANCELLED':
          this.markCancelled(worker, msg);
          break;
        case 'ERROR':
          this.markFailed(worker, msg.message, msg.code, msg.retryable);
          break;
        default:
          break;
      }
    });

    worker.on('error', (err: Error) => {
      if (!this.owns(worker)) return;
      this.markFailed(worker, err.message, 'DB_ERROR', false);
    });
  }

  private owns(worker: Worker, jobId?: string): boolean {
    if (!this.currentJob || this.currentJob.worker !== worker) return false;
    return jobId === undefined || this.currentJob.jobId === jobId;
  }

  private onProgress(msg: Extract<IngestWorkerMessage, { type: 'PROGRESS' }>): void {
    if (!this.currentJob) return;
    this.currentJob.progress = {
      phase: msg.phase,
      live: msg.live,
      movies: msg.movies,
      series: msg.series,
      radio: msg.radio,
      total: msg.total,
    };
    if (msg.phase === 'PERSIST') {
      const now = Date.now();
      if (now - this.lastPersistReloadAt > 2000) {
        this.db?.reload();
        this.lastPersistReloadAt = now;
      }
    }
    this.publishProgress();
  }

  private markDone(worker: Worker, msg: IngestDoneMessage): void {
    if (!this.currentJob) return;
    this.currentJob.status = 'done';
    this.currentJob.progress = countsOf(msg.counts);
    this.db?.reload();
    this.publishProgress();
    this.mainWindow.webContents.send('ingest:done', {
      jobId: msg.jobId,
      counts: msg.counts,
      durationMs: msg.durationMs,
    });
    this.mainWindow.webContents.send('catalog:ingestion-complete', msg.counts);
    this.releaseWorker(worker);
    this.notifyLifecycle('done');
  }

  private markCancelled(worker: Worker, msg: IngestDoneMessage | IngestCancelledMessage): void {
    if (!this.currentJob) return;
    this.currentJob.status = 'cancelled';
    this.currentJob.progress = { ...countsOf(msg.counts), phase: 'CANCELLED' };
    this.db?.reload();
    this.publishProgress();
    this.releaseWorker(worker);
    this.notifyLifecycle('cancelled');
  }

  private markFailed(worker: Worker, rawMessage: string, code: string, retryable: boolean): void {
    if (!this.currentJob || this.currentJob.worker !== worker) return;
    const message = publicFailureMessage(rawMessage);
    this.currentJob.status = 'error';
    this.currentJob.progress = { ...this.currentJob.progress, phase: 'ERROR', message };
    this.publishProgress(message);
    this.mainWindow.webContents.send('ingest:error', {
      jobId: this.currentJob.jobId,
      code,
      message,
      retryable,
    });
    this.releaseWorker(worker);
    this.notifyLifecycle('error');
  }

  private publishProgress(message?: string): void {
    if (!this.currentJob) return;
    const progress = this.currentJob.progress;
    const payload: ProgressPayload = {
      jobId: this.currentJob.jobId,
      phase: progress.phase,
      live: progress.live,
      movies: progress.movies,
      series: progress.series,
      radio: progress.radio,
      total: progress.total,
    };
    const text = message ?? progress.message;
    if (text) {
      payload.message = text;
      payload.errorMessage = text;
    }
    this.mainWindow.webContents.send('ingest:progress', payload);
  }

  private releaseWorker(worker: Worker): void {
    if (this.currentJob?.worker === worker) this.currentJob.worker = null;
    let pending: Promise<unknown>;
    try {
      pending = Promise.resolve(worker.terminate());
    } catch {
      pending = Promise.resolve();
    }
    const gate = pending.then(() => undefined, () => undefined);
    this.settling = gate;
    void gate.finally(() => {
      if (this.settling === gate) this.settling = null;
    });
  }
}
