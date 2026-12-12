import type { CatalogGroupedInputParsed } from '../../../../shared/schemas/catalog.js';
import type { CatalogGroupedOutput } from '../../../../shared/types/ipc.js';
import { enrichItems } from './list.js';
import { mapRowForType, tableForType } from './mappers.js';
import { uniqueSeriesRows } from './series.js';
import type { CatalogHandlerDeps } from './types.js';

/**
 * Rows by category (first `limit` items of each, by name). Rows without a
 * category are grouped under the title '' (sentinel). Series are
 * de-duplicated by show.
 */
export function groupedCatalog(deps: CatalogHandlerDeps, input: CatalogGroupedInputParsed): CatalogGroupedOutput {
  const { type, limit } = input;
  const table = tableForType(type);

  // Include NULL/empty group_title as ''. Series ingest often stores
  // rows without a category; excluding them made Series look empty.
  const groups = deps.db
    .prepare(
      `SELECT CASE WHEN group_title IS NULL OR group_title = '' THEN '' ELSE group_title END AS group_title,
              COUNT(*) as count
       FROM ${table}
       GROUP BY CASE WHEN group_title IS NULL OR group_title = '' THEN '' ELSE group_title END
       ORDER BY group_title`,
    )
    .all() as Array<{ group_title: string; count: number }>;

  return {
    groups: groups.map((g) => {
      const rows =
        g.group_title === ''
          ? deps.db
              .prepare(`SELECT * FROM ${table} WHERE group_title IS NULL OR group_title = '' ORDER BY name`)
              .all()
          : deps.db.prepare(`SELECT * FROM ${table} WHERE group_title = ? ORDER BY name`).all(g.group_title);
      const uniqueRows = type === 'series' ? uniqueSeriesRows(rows) : rows;
      const items = uniqueRows.slice(0, limit).map((r) => mapRowForType(type, r));
      return {
        // '' = no category. The renderer labels it; catalog:list takes '' back.
        title: g.group_title,
        count: type === 'series' ? uniqueRows.length : g.count,
        items: enrichItems(deps, type, items),
      };
    }),
  };
}
