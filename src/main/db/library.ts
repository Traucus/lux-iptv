import { existsSync, renameSync, writeFileSync } from 'node:fs';
import { createSqlJsDb, type SqlJsCompatDb } from './sqljs-adapter.js';

/**
 * library.db: the person's own data (favorites, TMDB cache). Owned only by
 * main and never opened by the ingest worker, so catalog refreshes (which
 * rewrite catalog.db and make main reload it) cannot alter it.
 */

const LIBRARY_SCHEMA = `
  CREATE TABLE IF NOT EXISTS favorites (
    content_type TEXT NOT NULL,
    name TEXT NOT NULL,
    added_at INTEGER NOT NULL,
    PRIMARY KEY (content_type, name)
  );
  CREATE TABLE IF NOT EXISTS tmdb_cache (
    content_type TEXT NOT NULL,
    name TEXT NOT NULL,
    status TEXT NOT NULL,
    tmdb_id INTEGER,
    title TEXT,
    overview TEXT,
    poster_path TEXT,
    backdrop_path TEXT,
    vote_average REAL,
    release_year INTEGER,
    genre_ids TEXT NOT NULL DEFAULT '[]',
    details_json TEXT,
    details_at INTEGER,
    fetched_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    PRIMARY KEY (content_type, name)
  );
  CREATE TABLE IF NOT EXISTS tmdb_person_cache (
    person_id INTEGER PRIMARY KEY,
    payload TEXT NOT NULL,
    fetched_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS tmdb_season_cache (
    tmdb_id INTEGER NOT NULL,
    season_number INTEGER NOT NULL,
    payload TEXT NOT NULL,
    fetched_at INTEGER NOT NULL,
    PRIMARY KEY (tmdb_id, season_number)
  );
`;

/** Debounce for writing library.db after a change. */
export const LIBRARY_FLUSH_DELAY_MS = 2000;
/** Debounce while the TMDB background pass writes many rows; the spec max. */
export const LIBRARY_BULK_FLUSH_DELAY_MS = 5000;

export type LibraryDbOptions = {
  /** File to write. Omit (or ':memory:') to never write. */
  path?: string;
  flushDelayMs?: number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
};

/**
 * Writes `bytes` to `path` through a temp file and a rename, so a crash
 * mid-write leaves the previous file intact.
 */
export function writeFileAtomic(path: string, bytes: Uint8Array): void {
  const temp = `${path}.tmp`;
  writeFileSync(temp, bytes);
  renameSync(temp, path);
}

export class LibraryDb {
  readonly db: SqlJsCompatDb;
  private readonly path: string | null;
  private timer: unknown = null;
  private flushDelayMs: number;
  private readonly setTimer: (fn: () => void, ms: number) => unknown;
  private readonly clearTimer: (handle: unknown) => void;

  constructor(db: SqlJsCompatDb, options: LibraryDbOptions = {}) {
    this.db = db;
    this.path = options.path && options.path !== ':memory:' ? options.path : null;
    this.flushDelayMs = options.flushDelayMs ?? LIBRARY_FLUSH_DELAY_MS;
    this.setTimer =
      options.setTimer ??
      ((fn, ms) => {
        const handle = setTimeout(fn, ms);
        handle.unref?.();
        return handle;
      });
    this.clearTimer =
      options.clearTimer ?? ((handle) => clearTimeout(handle as ReturnType<typeof setTimeout>));
    this.db.exec(LIBRARY_SCHEMA);
  }

  /** Debounce for the next writes (bulk TMDB pass: LIBRARY_BULK_FLUSH_DELAY_MS). */
  setFlushDelay(ms: number): void {
    this.flushDelayMs = Math.min(ms, LIBRARY_BULK_FLUSH_DELAY_MS);
  }

  /**
   * Schedules a write to disk. The first change arms the timer and later
   * changes ride on it, so a write happens at most `flushDelayMs` after any
   * change, even under a steady stream of changes.
   */
  markDirty(): void {
    if (this.timer !== null) return;
    this.timer = this.setTimer(() => {
      this.timer = null;
      this.flush();
    }, this.flushDelayMs);
  }

  /** Writes to disk now (atomically) and cancels any pending debounced write. */
  flush(): void {
    if (this.timer !== null) {
      this.clearTimer(this.timer);
      this.timer = null;
    }
    if (this.path) writeFileAtomic(this.path, this.db.raw.export());
  }

  get hasPendingFlush(): boolean {
    return this.timer !== null;
  }

  /** Flushes and closes. Call on before-quit. */
  close(): void {
    this.flush();
    this.db.raw.close();
  }
}

function openAt(path: string, options: LibraryDbOptions): LibraryDb {
  // In-place writes stay off: LibraryDb writes through writeFileAtomic.
  return new LibraryDb(createSqlJsDb(path), { ...options, path });
}

/**
 * Opens (or creates) library.db at `path`. Requires initSqlJsModule(). A file
 * that is not a valid database is renamed to `<path>.corrupt-<timestamp>` and
 * a fresh one starts; if even that fails, an in-memory library is used. It
 * never throws, so library.db can never abort startup.
 */
export function openLibraryDb(path: string, options: LibraryDbOptions = {}, now: () => number = Date.now): LibraryDb {
  try {
    return openAt(path, options);
  } catch (err) {
    console.error('[library] library.db unreadable, starting a new one', err);
  }
  try {
    if (existsSync(path)) renameSync(path, `${path}.corrupt-${now()}`);
    return openAt(path, options);
  } catch (err) {
    console.error('[library] cannot create library.db, using memory only', err);
    return new LibraryDb(createSqlJsDb(':memory:'), options);
  }
}
