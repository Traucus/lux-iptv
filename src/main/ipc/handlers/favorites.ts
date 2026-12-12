import type { IpcMain } from 'electron';
import { FavoriteKeySchema, type FavoriteKeyParsed } from '../../../shared/schemas/favorites.js';
import type { FavoriteEntry, FavoritesListOutput } from '../../../shared/types/ipc.js';
import type { LibraryDb } from '../../db/library.js';
import type { SqlJsCompatDb } from '../../db/sqljs-adapter.js';
import { seriesShowTitle } from '../../services/classifier.js';
import { invalidInput } from './catalog/errors.js';
import { enrichItems } from './catalog/list.js';
import { mapRowForType, tableForType } from './catalog/mappers.js';
import type { CatalogEnricher } from './catalog/types.js';

export type FavoritesHandlerDeps = {
  library: LibraryDb;
  db: SqlJsCompatDb;
  enricher?: CatalogEnricher;
  now?: () => number;
};

/**
 * Favorites live in library.db keyed by (content type, name), so they survive
 * catalog refreshes that change row ids (C07 moves them to stable identity).
 */
export function isFavorite(library: LibraryDb, key: FavoriteKeyParsed): boolean {
  return (
    library.db
      .prepare('SELECT 1 AS ok FROM favorites WHERE content_type = ? AND name = ?')
      .get(key.contentType, key.name) !== undefined
  );
}

/** Adds or removes the favorite. Returns whether it is a favorite afterwards. */
export function toggleFavorite(library: LibraryDb, key: FavoriteKeyParsed, now: number): boolean {
  const exists = isFavorite(library, key);
  if (exists) {
    library.db.prepare('DELETE FROM favorites WHERE content_type = ? AND name = ?').run(key.contentType, key.name);
  } else {
    library.db
      .prepare('INSERT INTO favorites (content_type, name, added_at) VALUES (?, ?, ?)')
      .run(key.contentType, key.name, now);
  }
  library.markDirty();
  return !exists;
}

/**
 * Current catalog row for a favorite. Series also match by show title, the
 * name `catalog:grouped` shows after de-duplicating episode-like rows.
 */
function findCatalogRow(db: SqlJsCompatDb, key: FavoriteKeyParsed): Record<string, unknown> | undefined {
  const table = tableForType(key.contentType);
  const exact = db.prepare(`SELECT * FROM ${table} WHERE name = ? ORDER BY id DESC LIMIT 1`).get(key.name);
  if (exact || key.contentType !== 'series') return exact;
  const like = `${key.name.replace(/[%_\\]/g, (m) => `\\${m}`)}%`;
  const candidates = db.prepare(`SELECT * FROM ${table} WHERE name LIKE ? ESCAPE '\\' ORDER BY id`).all(like);
  const row = candidates.find((c) => seriesShowTitle(String(c.name ?? '')) === key.name);
  return row ? { ...row, name: key.name } : undefined;
}

export function listFavorites(deps: FavoritesHandlerDeps): FavoritesListOutput {
  const rows = deps.library.db
    .prepare('SELECT content_type, name, added_at FROM favorites ORDER BY added_at DESC, name')
    .all();
  const items: FavoriteEntry[] = [];
  for (const raw of rows) {
    const parsed = FavoriteKeySchema.safeParse({ contentType: raw.content_type, name: raw.name });
    if (!parsed.success) continue;
    const key = parsed.data;
    const row = findCatalogRow(deps.db, key);
    const item = row
      ? (enrichItems({ db: deps.db, enricher: deps.enricher }, key.contentType, [
          mapRowForType(key.contentType, row),
        ])[0] ?? null)
      : null;
    items.push({ contentType: key.contentType, name: key.name, addedAt: Number(raw.added_at), item });
  }
  return { items };
}

export function registerFavoritesHandlers(ipcMain: IpcMain, deps: FavoritesHandlerDeps): void {
  ipcMain.handle('favorites:list', async () => ({ data: listFavorites(deps) }));

  ipcMain.handle('favorites:toggle', async (_event, input: unknown) => {
    const result = FavoriteKeySchema.safeParse(input);
    if (!result.success) return invalidInput(result.error.issues);
    const favorite = toggleFavorite(deps.library, result.data, (deps.now ?? Date.now)());
    return { data: { favorite } };
  });

  ipcMain.handle('favorites:has', async (_event, input: unknown) => {
    const result = FavoriteKeySchema.safeParse(input);
    if (!result.success) return invalidInput(result.error.issues);
    return { data: isFavorite(deps.library, result.data) };
  });
}
