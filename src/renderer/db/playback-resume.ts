import { openDB, DBSchema, IDBPDatabase } from 'idb';

/**
 * Playback resume persistence using IndexedDB via idb library.
 *
 * Design §7.7: Minimal IndexedDB store for VOD resume positions.
 * Database: lux-playback; Store: positions (keyPath: 'id' = `${type}:${id}`)
 *
 * Write throttling: every 5s during playback + on pause/unmount.
 */

export interface StoredPosition {
  id: string;           // `${type}:${id}` e.g. 'movie:42'
  position: number;     // Current playback position in seconds
  duration: number;     // Total duration in seconds
  updatedAt: number;    // Unix timestamp of last update
  /**
   * Marked as watched by the person ("Marcar como vista"). Optional: rows
   * written before the mark existed have no field. The player keeps the
   * mark unless the person really watches it again (see setPosition).
   * Same store and key as the positions, so no schema change is needed.
   */
  watched?: boolean;
}

/** What the player knows about the playback when it writes a position. */
export interface PositionWriteContext {
  /** Seconds actually played (not seeked) since this title was opened. */
  playedSeconds: number;
}

/**
 * The watched mark survives a write from the player while the person has
 * played less than this since opening the title…
 */
export const KEEP_MARK_PLAYED_S = 60;
/** …and the position is below this share of the duration. */
export const KEEP_MARK_RATIO = 0.9;

/**
 * Whether a player write must leave a watched row as it is. Opening a
 * marked title and leaving (or peeking at it) keeps the mark; playing it
 * again for a minute or more — a deliberate rewatch — replaces the mark
 * with the new position; reaching 90 % counts as watched anyway.
 */
export function keepsWatchedMark(position: number, duration: number, playedSeconds: number): boolean {
  if (playedSeconds >= KEEP_MARK_PLAYED_S) return false;
  return !(duration > 0 && position >= duration * KEEP_MARK_RATIO);
}

/** What can be marked: the keys the player writes positions under. */
export interface WatchKey {
  type: 'movie' | 'episode';
  id: number;
}

interface LuxPlaybackDB extends DBSchema {
  positions: {
    key: string;
    value: StoredPosition;
  };
}

const DB_NAME = 'lux-playback';
const DB_VERSION = 1;

let dbInstance: IDBPDatabase<LuxPlaybackDB> | null = null;

/**
 * Gets the IndexedDB instance, creating it if necessary.
 */
async function getDB(): Promise<IDBPDatabase<LuxPlaybackDB>> {
  if (dbInstance) return dbInstance;

  dbInstance = await openDB<LuxPlaybackDB>(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains('positions')) {
        db.createObjectStore('positions', { keyPath: 'id' });
      }
    },
  });

  return dbInstance;
}

/**
 * Generates the composite key for a position entry.
 */
function makeKey(type: string, id: number): string {
  return `${type}:${id}`;
}

/**
 * Gets the saved playback position for a content item.
 * @param type - Content type: 'movie' | 'episode'
 * @param id - Content ID
 * @returns StoredPosition or null if not found
 */
export async function getPosition(type: string, id: number): Promise<StoredPosition | null> {
  const db = await getDB();
  const key = makeKey(type, id);
  return (await db.get('positions', key)) ?? null;
}

export async function listPositions(): Promise<StoredPosition[]> {
  if (typeof indexedDB === 'undefined') return [];
  const db = await getDB();
  const rows = await db.getAll('positions');
  return rows.sort((a, b) => b.updatedAt - a.updatedAt);
}

/**
 * Sets the playback position for a content item.
 * @param type - Content type: 'movie' | 'episode'
 * @param id - Content ID
 * @param position - Current position in seconds
 * @param duration - Total duration in seconds
 * @param context - Playback since the title opened; without it nothing has
 *   played, so a watched mark is kept (see keepsWatchedMark).
 */
export async function setPosition(
  type: string,
  id: number,
  position: number,
  duration: number,
  context: PositionWriteContext = { playedSeconds: 0 },
): Promise<void> {
  const db = await getDB();
  const key = makeKey(type, id);
  const tx = db.transaction('positions', 'readwrite');
  const existing = await tx.store.get(key);
  if (existing?.watched && keepsWatchedMark(position, duration, context.playedSeconds)) {
    // Untouched: the mark, its position and its place in Continuar stay.
    await tx.done;
    return;
  }
  await tx.store.put({ id: key, position, duration, updatedAt: Date.now() });
  await tx.done;
}

/**
 * Clears the saved playback position for a content item.
 * @param type - Content type: 'movie' | 'episode'
 * @param id - Content ID
 */
export async function clearPosition(type: string, id: number): Promise<void> {
  const db = await getDB();
  const key = makeKey(type, id);
  await db.delete('positions', key);
}

/**
 * Marks titles watched or unwatched in one transaction.
 *
 * - Watched: keeps the row and sets `watched`; the position moves to the end
 *   (when the duration is known) so the player does not offer to resume.
 * - Unwatched: deletes the row, mark and saved position together.
 *
 * `updatedAt` is what Continuar follows (the most recent episode decides):
 * - A bulk mark (a season or the whole series, `bulk` true) moves it:
 *   `updatedAt` grows in the given order, so marking a season in play
 *   order makes its last episode the place the series continues from.
 * - A single mark (one episode or movie, `bulk` false) does not: the row
 *   keeps its `updatedAt` (0 for a new row), so ticking an older episode
 *   never takes Continuar away from the episode in progress.
 */
export async function markWatchedMany(
  keys: readonly WatchKey[],
  watched: boolean,
  bulk: boolean = keys.length > 1,
): Promise<void> {
  if (keys.length === 0) return;
  const db = await getDB();
  const tx = db.transaction('positions', 'readwrite');
  const base = Date.now();
  for (const [index, key] of keys.entries()) {
    const id = makeKey(key.type, key.id);
    if (!watched) {
      await tx.store.delete(id);
      continue;
    }
    const existing = await tx.store.get(id);
    const duration = existing && existing.duration > 0 ? existing.duration : 0;
    const updatedAt = bulk ? base + index : (existing?.updatedAt ?? 0);
    await tx.store.put({ id, position: duration, duration, updatedAt, watched: true });
  }
  await tx.done;
}

/** Marks one movie or episode watched or unwatched (a single mark; see markWatchedMany). */
export async function markWatched(type: WatchKey['type'], id: number, watched: boolean): Promise<void> {
  await markWatchedMany([{ type, id }], watched, false);
}

// The throttled writer the player uses lives in `position-throttler.ts`.