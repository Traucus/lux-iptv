import { describe, it, expect, beforeAll, beforeEach, afterEach, vi } from 'vitest';
import { mkdtempSync, rmSync, existsSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { IpcMain } from 'electron';
import { createSqlJsDb, initSqlJsModule, type SqlJsCompatDb } from '../../src/main/db/sqljs-adapter.js';
import { loadMigrations, migrate } from '../../src/main/db/migrate';
import { LIBRARY_FLUSH_DELAY_MS, LibraryDb, openLibraryDb } from '../../src/main/db/library';
import { registerFavoritesHandlers } from '../../src/main/ipc/handlers/favorites';
import { registerAppHandlers } from '../../src/main/ipc/handlers/app';
import type { FavoritesListOutput } from '../../src/shared/types/ipc';

const MIGRATIONS_DIR = join(__dirname, '../../src/main/db/migrations');
type Handler = (event: unknown, input?: unknown) => Promise<unknown>;

function capture(): { ipc: IpcMain; handlers: Record<string, Handler> } {
  const handlers: Record<string, Handler> = {};
  const ipc = { handle: (channel: string, fn: Handler) => void (handlers[channel] = fn) } as unknown as IpcMain;
  return { ipc, handlers };
}

beforeAll(async () => {
  await initSqlJsModule();
});

describe('library.db', () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'lux-library-'));
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('creates its tables, writes within the debounce and on close', () => {
    expect(LIBRARY_FLUSH_DELAY_MS).toBeLessThanOrEqual(5000);
    const timers: Array<{ fn: () => void; ms: number }> = [];
    const path = join(dir, 'library.db');
    const library = openLibraryDb(path, { setTimer: (fn, ms) => timers.push({ fn, ms }), clearTimer: () => undefined });
    library.db.prepare("INSERT INTO favorites VALUES ('movie', 'Coco', 1)").run();
    library.markDirty();
    library.markDirty();
    expect(timers).toHaveLength(1);
    expect(timers[0]?.ms).toBe(LIBRARY_FLUSH_DELAY_MS);
    expect(existsSync(path)).toBe(false);
    timers[0]?.fn();
    expect(library.hasPendingFlush).toBe(false);
    expect(openLibraryDb(path).db.prepare('SELECT name FROM favorites').all()).toEqual([{ name: 'Coco' }]);

    library.db.prepare("INSERT INTO favorites VALUES ('series', 'Dark', 2)").run();
    library.markDirty();
    library.close();
    expect(openLibraryDb(path).db.prepare('SELECT COUNT(*) AS c FROM favorites').get()).toEqual({ c: 2 });
  });

  it('writes atomically through a temp file', () => {
    const path = join(dir, 'library.db');
    const library = openLibraryDb(path);
    library.db.prepare("INSERT INTO favorites VALUES ('movie', 'Coco', 1)").run();
    library.flush();
    expect(existsSync(`${path}.tmp`)).toBe(false);
    expect(openLibraryDb(path).db.prepare('SELECT name FROM favorites').all()).toEqual([{ name: 'Coco' }]);
  });

  it('a corrupt file is set aside and a fresh library starts; startup never fails', () => {
    const path = join(dir, 'library.db');
    writeFileSync(path, 'this is not a sqlite database at all, just text padding the header');
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const library = openLibraryDb(path, {}, () => 42);
    expect(existsSync(`${path}.corrupt-42`)).toBe(true);
    expect(library.db.prepare('SELECT COUNT(*) AS c FROM favorites').get()).toEqual({ c: 0 });
    library.flush();
    expect(openLibraryDb(path).db.prepare('SELECT COUNT(*) AS c FROM tmdb_cache').get()).toEqual({ c: 0 });
  });

  it('uses real timers by default', () => {
    vi.useFakeTimers();
    try {
      const path = join(dir, 'library.db');
      const library = openLibraryDb(path);
      library.markDirty();
      expect(existsSync(path)).toBe(false);
      vi.advanceTimersByTime(LIBRARY_FLUSH_DELAY_MS);
      expect(existsSync(path)).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('favorites IPC', () => {
  let dir: string;
  let catalogPath: string;
  let catalog: SqlJsCompatDb;
  let library: LibraryDb;
  let handlers: Record<string, Handler>;

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'lux-fav-'));
    catalogPath = join(dir, 'catalog.db');
    catalog = createSqlJsDb(catalogPath);
    migrate(catalog, loadMigrations(MIGRATIONS_DIR));
    catalog.exec(`
      INSERT INTO vod_movies (id, name, url, added_at) VALUES (10, 'Ad Astra', 'm1', 1);
      INSERT INTO series (id, name, url, added_at) VALUES (20, 'Dark - S01E01 - Secretos', 's1', 1);
      INSERT INTO live_channels (id, name, url, added_at) VALUES (30, 'Canal 7', 'l1', 1);
    `);
    catalog.flush();
    library = new LibraryDb(createSqlJsDb(':memory:'), { setTimer: () => 1, clearTimer: () => undefined });
    const captured = capture();
    handlers = captured.handlers;
    registerFavoritesHandlers(captured.ipc, { library, db: catalog, now: () => 1234 });
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('toggle twice ends with no favorite', async () => {
    const key = { contentType: 'movie', name: 'Ad Astra' };
    expect(await handlers['favorites:toggle']?.({}, key)).toEqual({ data: { favorite: true } });
    expect(await handlers['favorites:has']?.({}, key)).toEqual({ data: true });
    expect(library.hasPendingFlush).toBe(true);
    expect(await handlers['favorites:toggle']?.({}, key)).toEqual({ data: { favorite: false } });
    expect(await handlers['favorites:has']?.({}, key)).toEqual({ data: false });
  });

  it('invalid input changes nothing', async () => {
    for (const bad of [{ contentType: 'episode', name: 'X' }, { contentType: 'movie', name: '' }, null]) {
      expect(await handlers['favorites:toggle']?.({}, bad)).toEqual(
        expect.objectContaining({ error: expect.objectContaining({ code: 'INVALID_INPUT' }) }),
      );
    }
    expect(await handlers['favorites:has']?.({}, {})).toEqual(
      expect.objectContaining({ error: expect.objectContaining({ code: 'INVALID_INPUT' }) }),
    );
    expect(library.db.prepare('SELECT COUNT(*) AS c FROM favorites').get()).toEqual({ c: 0 });
  });

  it('lists favorites resolved to the current rows, and keeps unavailable ones', async () => {
    await handlers['favorites:toggle']?.({}, { contentType: 'movie', name: 'Ad Astra' });
    await handlers['favorites:toggle']?.({}, { contentType: 'series', name: 'Dark' });
    await handlers['favorites:toggle']?.({}, { contentType: 'live', name: 'Canal 7' });
    await handlers['favorites:toggle']?.({}, { contentType: 'movie', name: 'Ya no está' });
    const { data } = (await handlers['favorites:list']?.({})) as { data: FavoritesListOutput };
    const byName = new Map(data.items.map((f) => [f.name, f]));
    expect(byName.get('Ad Astra')?.item).toMatchObject({ id: 10, enrichmentStatus: 'not_found' });
    expect(byName.get('Dark')?.item).toMatchObject({ id: 20, name: 'Dark' });
    expect(byName.get('Canal 7')?.item?.id).toBe(30);
    expect(byName.get('Ya no está')).toEqual({ contentType: 'movie', name: 'Ya no está', addedAt: 1234, item: null });
  });

  it('a refresh that changes ids keeps the favorite and resolves the new row', async () => {
    await handlers['favorites:toggle']?.({}, { contentType: 'movie', name: 'Ad Astra' });
    // The ingest thread rewrites catalog.db; main reloads it.
    const worker = createSqlJsDb(catalogPath);
    worker.exec("DELETE FROM vod_movies; INSERT INTO vod_movies (id, name, url, added_at) VALUES (99, 'Ad Astra', 'm1', 2);");
    worker.close();
    catalog.reload();
    const { data } = (await handlers['favorites:list']?.({})) as { data: FavoritesListOutput };
    expect(data.items).toHaveLength(1);
    expect(data.items[0]?.item?.id).toBe(99);
  });
});

describe('app:openTrailer', () => {
  it('opens only a YouTube watch URL for a valid id', async () => {
    const openExternal = vi.fn().mockResolvedValue(undefined);
    const { ipc, handlers } = capture();
    registerAppHandlers(ipc, { openExternal });
    expect(await handlers['app:openTrailer']?.({}, { key: 'dQw4w9WgXcQ' })).toEqual({ data: true });
    expect(openExternal).toHaveBeenCalledWith('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    for (const bad of [{ key: 'https://evil.example' }, { key: 'short' }, { key: 'dQw4w9WgXc/' }, {}]) {
      expect(await handlers['app:openTrailer']?.({}, bad)).toEqual(
        expect.objectContaining({ error: expect.objectContaining({ code: 'INVALID_INPUT' }) }),
      );
    }
    expect(openExternal).toHaveBeenCalledTimes(1);
    openExternal.mockRejectedValueOnce(new Error('no browser'));
    expect(await handlers['app:openTrailer']?.({}, { key: 'dQw4w9WgXcQ' })).toEqual(
      expect.objectContaining({ error: expect.objectContaining({ code: 'INTERNAL' }) }),
    );
  });
});
