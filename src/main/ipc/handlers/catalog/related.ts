import type { CatalogRelatedInputParsed } from '../../../../shared/schemas/catalog.js';
import type { CatalogRelatedOutput, EnrichedCatalogItem } from '../../../../shared/types/ipc.js';
import { seriesShowTitle } from '../../../services/classifier.js';
import { addGroupCondition, enrichItems, loadItems, ORDER_BY } from './list.js';
import { tableForType } from './mappers.js';
import type { CatalogHandlerDeps } from './types.js';

type TitleType = 'movie' | 'series';
type Light = Record<string, unknown>;

/** Rows read per page by the category fallback, as a multiple of the limit. */
const GROUP_PAGE_FACTOR = 5;

/** Same-title key: the show for series (any episode row), the trimmed name for movies. */
function titleKey(type: TitleType, name: unknown): string {
  const text = String(name ?? '');
  return (type === 'series' ? seriesShowTitle(text) : text.trim()).toLowerCase();
}

/**
 * One row per title, in the order received (newest first): series by show
 * title (whatever the category, with the show as name), movies by their TMDB
 * cache name, so the same film in two categories is one card.
 */
class UniqueTitles {
  private readonly seen = new Set<string>();
  readonly rows: Light[] = [];

  constructor(
    private readonly deps: CatalogHandlerDeps,
    private readonly type: TitleType,
  ) {}

  /** Adds the row unless its title is already there; true when added. */
  add(row: Light): boolean {
    const name = String(row.name ?? '');
    const key =
      this.type === 'series'
        ? seriesShowTitle(name).toLowerCase()
        : (this.deps.enricher?.cacheName('movie', name) ?? name.trim());
    if (this.seen.has(key)) return false;
    this.seen.add(key);
    this.rows.push(this.type === 'series' ? { ...row, name: seriesShowTitle(name) } : row);
    return true;
  }
}

/**
 * Light `{ id, name, group_title }` rows whose TMDB cache name is in `names`,
 * most recently added first. A cache name is a prefix of the catalog name
 * (series drop the episode tail, movies only trim), so each name is an index
 * range on `name`; only those rows (and the few names starting with a space
 * or control character, which trimming would change) reach JS, where the
 * exact cache name is checked.
 */
function rowsForCacheNames(deps: CatalogHandlerDeps, type: TitleType, names: ReadonlySet<string>): Light[] {
  const enricher = deps.enricher;
  const prefixes = [...names].filter((n) => n.length > 0);
  if (!enricher || prefixes.length === 0) return [];
  const table = tableForType(type);
  return deps.db
    .prepare(
      `SELECT id, name, group_title FROM ${table} WHERE id IN (
         SELECT t.id FROM json_each(?) AS j
         JOIN ${table} AS t ON t.name >= j.value AND t.name < j.value || char(1114111)
         UNION ALL SELECT id FROM ${table} WHERE name < '!'
       ) ORDER BY ${ORDER_BY.recent}`,
    )
    .all(JSON.stringify(prefixes))
    .filter((row) => names.has(enricher.cacheName(type, String(row.name ?? ''))));
}

/**
 * Up to `limit` titles of the category, most recently added first, without
 * the rows `skip` rejects. Reads in pages until enough distinct titles.
 */
function groupRows(
  deps: CatalogHandlerDeps,
  type: TitleType,
  groupTitle: string,
  skip: (row: Light) => boolean,
  limit: number,
): Light[] {
  const conditions: string[] = [];
  const params: unknown[] = [];
  addGroupCondition(groupTitle, conditions, params);
  const statement = deps.db.prepare(
    `SELECT id, name, group_title FROM ${tableForType(type)} WHERE ${conditions.join(' AND ')}
     ORDER BY ${ORDER_BY.recent} LIMIT ? OFFSET ?`,
  );
  const unique = new UniqueTitles(deps, type);
  const page = limit * GROUP_PAGE_FACTOR;
  for (let offset = 0; ; offset += page) {
    const rows = statement.all(...params, page, offset);
    for (const row of rows) {
      if (!skip(row) && unique.add(row) && unique.rows.length >= limit) return unique.rows;
    }
    if (rows.length < page) return unique.rows;
  }
}

function toItems(deps: CatalogHandlerDeps, type: TitleType, rows: Light[]): EnrichedCatalogItem[] {
  return enrichItems(deps, type, loadItems(deps, type, rows));
}

/**
 * `catalog:related`: titles of the same type that share TMDB genres with the
 * given one (more shared genres first, then most recently added), or, when it
 * has no TMDB genres, titles of its provider category (most recent first).
 * One card per title. Null when the title does not exist.
 */
export function relatedCatalog(deps: CatalogHandlerDeps, input: CatalogRelatedInputParsed): CatalogRelatedOutput | null {
  const { type, id, limit } = input;
  const source = deps.db.prepare(`SELECT id, name, group_title FROM ${tableForType(type)} WHERE id = ?`).get(id);
  if (!source) return null;
  const sourceKey = titleKey(type, source.name);
  const isSelf = (row: Light): boolean => Number(row.id) === id || titleKey(type, row.name) === sourceKey;

  const enricher = deps.enricher;
  const overlap = enricher?.genreOverlap(type, String(source.name ?? '')) ?? null;
  if (enricher && overlap) {
    const unique = new UniqueTitles(deps, type);
    for (const row of rowsForCacheNames(deps, type, new Set(overlap.keys()))) {
      if (!isSelf(row)) unique.add(row);
    }
    const scored = unique.rows.map((row) => ({
      row,
      shared: overlap.get(enricher.cacheName(type, String(row.name ?? ''))) ?? 0,
    }));
    // Stable sort: equal counts keep the most-recent order.
    scored.sort((a, b) => b.shared - a.shared);
    const items = toItems(deps, type, scored.slice(0, limit).map((s) => s.row));
    return { items, basis: items.length > 0 ? 'genre' : 'none' };
  }

  const rows = groupRows(deps, type, String(source.group_title ?? ''), isSelf, limit);
  const items = toItems(deps, type, rows);
  return { items, basis: items.length > 0 ? 'group' : 'none' };
}

/**
 * Catalog titles whose TMDB cache name is in `names`, one per title, most
 * recently added first. Used by `tmdb:personTitles`.
 */
export function titlesForCacheNames(
  deps: CatalogHandlerDeps,
  type: TitleType,
  names: ReadonlySet<string>,
): EnrichedCatalogItem[] {
  const unique = new UniqueTitles(deps, type);
  for (const row of rowsForCacheNames(deps, type, names)) unique.add(row);
  return toItems(deps, type, unique.rows);
}
