import {
  qualityFromName,
  searchKey,
  yearFromName,
  type QualityTag,
} from '../../../../shared/catalog-naming.js';
import type { SqlJsCompatDb } from '../../../db/sqljs-adapter.js';

export type DerivedColumns = { titleYear: number | null; quality: QualityTag | null; searchName: string };

/**
 * Provider year when valid, else a year written in the name; quality from
 * the name; lower-case accent-free name for searching.
 */
export function deriveColumns(name: string, providerYear: unknown): DerivedColumns {
  const year = Number(providerYear);
  const titleYear = Number.isInteger(year) && year >= 1900 && year <= 2100 ? year : yearFromName(name);
  return { titleYear, quality: qualityFromName(name), searchName: searchKey(name) };
}

const TABLES: ReadonlyArray<{ table: string; hasYear: boolean }> = [
  { table: 'live_channels', hasYear: false },
  { table: 'vod_movies', hasYear: true },
  { table: 'series', hasYear: true },
];

/**
 * Computes `title_year`, `quality` and `search_name` for rows imported before
 * migration 0005 (`derived = 0`) and marks them `derived = 1`. Returns how
 * many rows changed.
 */
export function backfillDerivedColumns(db: SqlJsCompatDb): number {
  let changed = 0;
  const run = db.transaction(() => {
    for (const { table, hasYear } of TABLES) {
      const rows = db
        .prepare(`SELECT id, name, ${hasYear ? 'year' : 'NULL AS year'} FROM ${table} WHERE derived = 0`)
        .all();
      const update = db.prepare(
        `UPDATE ${table} SET title_year = ?, quality = ?, search_name = ?, derived = 1 WHERE id = ?`,
      );
      for (const row of rows) {
        const { titleYear, quality, searchName } = deriveColumns(String(row.name ?? ''), row.year);
        update.run(titleYear, quality, searchName, row.id);
        changed++;
      }
    }
  });
  run();
  return changed;
}
