import { QUALITY_ORDER, searchKey, type QualityTag } from '../../../../shared/catalog-naming.js';
import type {
  CatalogFacetsInputParsed,
  CatalogListInputParsed,
} from '../../../../shared/schemas/catalog.js';
import type {
  CatalogFacetsOutput,
  CatalogItem,
  CatalogListOutput,
  CatalogType,
  EnrichedCatalogItem,
} from '../../../../shared/types/ipc.js';
import { withoutEnrichment } from '../../../services/tmdb/merge.js';
import { mapRowForType, tableForType } from './mappers.js';
import { uniqueSeriesRows } from './series.js';
import type { CatalogHandlerDeps } from './types.js';

type Where = { clause: string; params: unknown[] };

export const ORDER_BY: Record<CatalogListInputParsed['sort'], string> = {
  name: 'name COLLATE NOCASE, id',
  // Provider date first (newest), then rows without it by import order (newest).
  recent: 'provider_added_at IS NULL, provider_added_at DESC, id DESC',
  year: 'title_year IS NULL, title_year DESC, name COLLATE NOCASE, id',
};

export function enrichItems(deps: CatalogHandlerDeps, type: CatalogType, items: CatalogItem[]): EnrichedCatalogItem[] {
  if (deps.enricher) return deps.enricher.enrich(type, items);
  return items.map((item) => withoutEnrichment(item, 'not_found'));
}

function buildWhere(conditions: string[], params: unknown[]): Where {
  return { clause: conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '', params };
}

/**
 * Category condition. `undefined` = every category; '' = the no-category
 * group (`catalog:grouped` title ''), i.e. NULL or empty group_title.
 */
export function addGroupCondition(groupTitle: string | undefined, conditions: string[], params: unknown[]): void {
  if (groupTitle === undefined) return;
  const trimmed = groupTitle.trim();
  if (trimmed === '') {
    conditions.push(`(group_title IS NULL OR group_title = '')`);
  } else {
    conditions.push('group_title = ?');
    params.push(trimmed);
  }
}

/**
 * Ids of rows whose TMDB cache name has the genre. library.db is a separate
 * database, so the match runs in JS (once per call) and comes back as a JSON
 * id list.
 */
function idsWithGenre(deps: CatalogHandlerDeps, type: 'movie' | 'series', genreId: number, base: Where): number[] {
  const enricher = deps.enricher;
  if (!enricher) return [];
  const names = enricher.namesWithGenre(type, genreId);
  if (names.size === 0) return [];
  const rows = deps.db.prepare(`SELECT id, name FROM ${tableForType(type)} ${base.clause}`).all(...base.params);
  return rows
    .filter((row) => names.has(enricher.cacheName(type, String(row.name ?? ''))))
    .map((row) => Number(row.id));
}

function listWhere(deps: CatalogHandlerDeps, input: CatalogListInputParsed): Where {
  const conditions: string[] = [];
  const params: unknown[] = [];
  const search = input.search?.trim();
  if (search) {
    // Accent- and case-insensitive: search_name is searchKey(name) (0005).
    conditions.push(`COALESCE(search_name, lower(name)) LIKE ? ESCAPE '\\'`);
    params.push(`%${searchKey(search).replace(/[%_\\]/g, (m) => `\\${m}`)}%`);
  }
  addGroupCondition(input.groupTitle, conditions, params);
  if (input.year !== undefined) {
    conditions.push('title_year = ?');
    params.push(input.year);
  }
  if (input.quality !== undefined) {
    conditions.push('quality = ?');
    params.push(input.quality);
  }
  if (input.genreId !== undefined && (input.type === 'movie' || input.type === 'series')) {
    const ids = idsWithGenre(deps, input.type, input.genreId, buildWhere([...conditions], [...params]));
    conditions.push('id IN (SELECT value FROM json_each(?))');
    params.push(JSON.stringify(ids));
  }
  return buildWhere(conditions, params);
}

/**
 * Series list de-duplicated by show (same key and name as `catalog:grouped`):
 * the first row in sort order stands for the show. Paging runs over the
 * de-duplicated list, so totals and pages are stable. Bounded by the size of
 * the series table (one light id/name/category read).
 */
function listSeries(deps: CatalogHandlerDeps, input: CatalogListInputParsed, where: Where): CatalogListOutput {
  const light = deps.db
    .prepare(`SELECT id, name, group_title FROM series ${where.clause} ORDER BY ${ORDER_BY[input.sort]}`)
    .all(...where.params);
  const unique = uniqueSeriesRows(light);
  const page = unique.slice(input.offset, input.offset + input.limit);
  return { items: enrichItems(deps, 'series', loadItems(deps, 'series', page)), total: unique.length };
}

/**
 * Full catalog items for light `{ id, name }` rows, in their order, in one
 * query. The light name wins (series carry the show title).
 */
export function loadItems(
  deps: CatalogHandlerDeps,
  type: 'movie' | 'series',
  light: ReadonlyArray<Record<string, unknown>>,
): CatalogItem[] {
  if (light.length === 0) return [];
  const full = new Map(
    deps.db
      .prepare(`SELECT * FROM ${tableForType(type)} WHERE id IN (SELECT value FROM json_each(?))`)
      .all(JSON.stringify(light.map((r) => Number(r.id))))
      .map((row) => [Number(row.id), row] as const),
  );
  return light.flatMap((r) => {
    const row = full.get(Number(r.id));
    return row ? [mapRowForType(type, { ...row, name: r.name })] : [];
  });
}

export function listCatalog(deps: CatalogHandlerDeps, input: CatalogListInputParsed): CatalogListOutput {
  const table = tableForType(input.type);
  const where = listWhere(deps, input);
  if (input.type === 'series') return listSeries(deps, input, where);
  const countRow = deps.db.prepare(`SELECT COUNT(*) AS c FROM ${table} ${where.clause}`).get(...where.params);
  const rows = deps.db
    .prepare(`SELECT * FROM ${table} ${where.clause} ORDER BY ${ORDER_BY[input.sort]} LIMIT ? OFFSET ?`)
    .all(...where.params, input.limit, input.offset);
  const items = rows.map((row) => mapRowForType(input.type, row));
  return { items: enrichItems(deps, input.type, items), total: Number(countRow?.c ?? 0) };
}

export function catalogFacets(deps: CatalogHandlerDeps, input: CatalogFacetsInputParsed): CatalogFacetsOutput {
  const table = tableForType(input.type);
  const conditions: string[] = [];
  const params: unknown[] = [];
  addGroupCondition(input.groupTitle, conditions, params);
  const where = buildWhere(conditions, params);
  const and = where.clause ? `${where.clause} AND` : 'WHERE';
  const years = deps.db
    .prepare(`SELECT DISTINCT title_year FROM ${table} ${and} title_year IS NOT NULL ORDER BY title_year DESC`)
    .all(...where.params)
    .map((row) => Number(row.title_year));
  const present = new Set(
    deps.db
      .prepare(`SELECT DISTINCT quality FROM ${table} ${and} quality IS NOT NULL`)
      .all(...where.params)
      .map((row) => String(row.quality)),
  );
  const qualities: QualityTag[] = QUALITY_ORDER.filter((q) => present.has(q));
  if (input.type === 'live' || !deps.enricher) {
    return { years, qualities, genres: [], pendingTmdb: 0 };
  }
  const names = deps.db
    .prepare(`SELECT DISTINCT name FROM ${table} ${where.clause}`)
    .all(...where.params)
    .map((row) => String(row.name ?? ''));
  const { genres, pending } = deps.enricher.genreFacets(input.type, names);
  return { years, qualities, genres, pendingTmdb: pending };
}
