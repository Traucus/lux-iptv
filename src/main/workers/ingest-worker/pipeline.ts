import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSqlJsDb, initSqlJsModule, type SqlJsCompatDb } from '../../db/sqljs-adapter.js';
import { migrate } from '../../db/migrate.js';
import { fetchM3U, type M3UEntry } from '../../services/m3u-client.js';
import { fetchXtreamLive, fetchXtreamVod, fetchXtreamSeries } from '../../services/xtream-client.js';
import { ingestAbortSignal, isIngestAborted, setIngestAborted } from './abort.js';
import { emitCancelled, emitDone, emitError, emitLog, emitProgress } from './messages.js';
import { persistBatches } from './persist.js';
import type { IngestCounts, IngestWorkerData } from './types.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

type FailureCode = 'AUTH_FAILED' | 'CONNECTION_ERROR' | 'PARSE_ERROR' | 'DB_ERROR';

interface PipelineFailure {
  code: FailureCode;
  message: string;
  retryable: boolean;
  error: Error;
}

/**
 * Opens the SQLite catalog DB and ensures the schema is applied.
 * Returns null when dbPath is missing (e.g. unit tests that don't need a DB).
 */
function openCatalogDb(dbPath: string | undefined): SqlJsCompatDb | null {
  if (!dbPath) return null;
  const db = createSqlJsDb(dbPath);
  db.pragma('foreign_keys = ON');
  // The migration is applied at app startup before the worker is spawned, so
  // we don't re-run it here. The schema is expected to exist.
  return db;
}

function getMigrationsDir(): string {
  // dist/main/workers/ingest-worker.js → dist/main/db/migrations
  // After the split: dist/main/workers/ingest-worker/pipeline.js → same target
  return join(__dirname, '..', '..', 'db', 'migrations');
}

function isCancellation(err?: unknown): boolean {
  if (isIngestAborted()) return true;
  return err instanceof Error && err.name === 'AbortError';
}

function toFailure(err: unknown): PipelineFailure {
  const message = err instanceof Error ? err.message : 'Unknown error';
  const code: FailureCode = message.includes('AUTH_FAILED') ? 'AUTH_FAILED' : 'CONNECTION_ERROR';
  return {
    code,
    message,
    retryable: code === 'CONNECTION_ERROR',
    error: err instanceof Error ? err : new Error(message),
  };
}

/**
 * Runs the ingestion pipeline end-to-end inside the worker thread.
 * Exported for testing — production uses the parentPort message handler.
 * close() (which flushes) always runs before DONE or CANCELLED.
 */
export async function runIngestion(data: IngestWorkerData): Promise<IngestCounts> {
  setIngestAborted(false);
  const startTime = Date.now();
  await initSqlJsModule();

  const db = openCatalogDb(data.dbPath);
  if (!db) {
    emitError('DB_ERROR', 'DB_ERROR: missing dbPath in workerData', false);
    throw new Error('DB_ERROR: missing dbPath in workerData');
  }

  let outcome: 'done' | 'cancelled' | 'error' = 'done';
  const recorded: { failure: PipelineFailure | null } = { failure: null };
  const counts: IngestCounts = { live: 0, movies: 0, series: 0, radio: 0, total: 0 };
  const signal = ingestAbortSignal();

  const fail = (err: unknown): void => {
    if (isCancellation(err)) {
      outcome = 'cancelled';
      return;
    }
    recorded.failure = toFailure(err);
    outcome = 'error';
  };
  const stopIfAborted = (): boolean => {
    if (!isIngestAborted()) return false;
    outcome = 'cancelled';
    return true;
  };

  try {
    const { loadMigrations } = await import('../../db/migrate.js');
    const migrations = loadMigrations(getMigrationsDir());
    migrate(db, migrations);
    emitLog('DB ready, migrations applied');
    if (stopIfAborted()) {
      // Cancel arrived while migrations ran. Do not fetch.
    } else if (data.source === 'm3u') {
      outcome = await ingestM3u(data, db, counts, signal, fail, stopIfAborted);
    } else {
      outcome = await ingestXtream(data, db, counts, signal, fail, stopIfAborted);
    }
  } finally {
    db.close();
  }

  const durationMs = Date.now() - startTime;
  const failure = recorded.failure;
  if (outcome === 'error' && failure) {
    emitError(failure.code, failure.message, failure.retryable);
    throw failure.error;
  }
  if (outcome === 'cancelled' || isIngestAborted()) {
    emitCancelled(counts, durationMs);
    return { ...counts, aborted: true };
  }
  emitDone(counts, durationMs);
  return counts;
}

async function ingestM3u(
  data: IngestWorkerData,
  db: SqlJsCompatDb,
  counts: IngestCounts,
  signal: AbortSignal,
  fail: (err: unknown) => void,
  stopIfAborted: () => boolean,
): Promise<'done' | 'cancelled' | 'error'> {
  if (!data.url) {
    fail(new Error('CONNECTION_ERROR: M3U source requires url'));
    return 'error';
  }
  emitProgress('FETCH', counts);
  emitLog(`Fetching M3U from ${data.url}`);
  let entries: M3UEntry[];
  try {
    entries = await fetchM3U(data.url, { signal });
    emitLog(`M3U fetched: ${entries.length} entries`);
  } catch (err) {
    fail(err);
    return isCancellation(err) ? 'cancelled' : 'error';
  }
  if (stopIfAborted()) return 'cancelled';
  persistBatches(db, entries, counts);
  return isIngestAborted() ? 'cancelled' : 'done';
}

async function ingestXtream(
  data: IngestWorkerData,
  db: SqlJsCompatDb,
  counts: IngestCounts,
  signal: AbortSignal,
  fail: (err: unknown) => void,
  stopIfAborted: () => boolean,
): Promise<'done' | 'cancelled' | 'error'> {
  if (!data.credentials) {
    fail(new Error('CONNECTION_ERROR: Xtream source requires credentials'));
    return 'error';
  }
  emitLog(`Xtream: fetching from ${data.credentials.server} as ${data.credentials.username}`);
  try {
    emitProgress('FETCH_LIVE', counts);
    const liveEntries = await fetchXtreamLive(data.credentials, undefined, signal);
    if (stopIfAborted()) return 'cancelled';
    emitLog(`Xtream live: ${liveEntries.length} channels`);
    persistBatches(db, liveEntries, counts);
    db.flush();
    if (stopIfAborted()) return 'cancelled';

    emitProgress('FETCH_VOD', counts);
    const vodEntries = await fetchXtreamVod(data.credentials, undefined, signal);
    if (stopIfAborted()) return 'cancelled';
    emitLog(`Xtream VOD: ${vodEntries.length} movies`);
    persistBatches(db, vodEntries, counts);
    db.flush();
    if (stopIfAborted()) return 'cancelled';

    emitProgress('FETCH_SERIES', counts);
    const seriesEntries = await fetchXtreamSeries(data.credentials, undefined, signal);
    if (stopIfAborted()) return 'cancelled';
    emitLog(`Xtream series: ${seriesEntries.length} shows`);
    db.exec('DELETE FROM episodes');
    db.exec('DELETE FROM series');
    persistBatches(db, seriesEntries, counts);
    db.flush();
    emitLog(`Xtream persisted live=${counts.live} movies=${counts.movies} series=${counts.series}`);
    return isIngestAborted() ? 'cancelled' : 'done';
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error';
    emitLog(`Xtream error: ${message}`);
    fail(err);
    return isCancellation(err) ? 'cancelled' : 'error';
  }
}
