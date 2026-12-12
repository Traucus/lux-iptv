import type { IpcMain } from 'electron';
import type { CatalogGetByIdInputParsed } from '../../../shared/schemas/catalog.js';
import type { SeriesDetail } from '../../../shared/types/ipc.js';
import {
  CatalogFacetsInputSchema,
  CatalogGetByIdInputSchema,
  CatalogGroupedInputSchema,
  CatalogListInputSchema,
  CatalogRelatedInputSchema,
} from '../../../shared/schemas/catalog.js';
import { invalidInput, notFound } from './catalog/errors.js';
import { groupedCatalog } from './catalog/grouped.js';
import { catalogFacets, enrichItems, listCatalog } from './catalog/list.js';
import { mapEpisodeRow, mapRowForType, mapSeriesRow, tableForType } from './catalog/mappers.js';
import { relatedCatalog } from './catalog/related.js';
import { hydrateSeriesEpisodes, loadSeriesEpisodes } from './catalog/series.js';
import type { CatalogHandlerDeps } from './catalog/types.js';

/**
 * Catalog IPC handler — paginated reads against the SQLite catalog DB
 * (live_channels / vod_movies / series / episodes), with TMDB data merged
 * from library.db by the enricher.
 */

export type { CatalogEnricher, CatalogHandlerDeps } from './catalog/types.js';

async function seriesDetail(
  deps: CatalogHandlerDeps,
  id: number,
  row: Record<string, unknown>,
): Promise<SeriesDetail> {
  let xtreamInfo = null;
  let episodes = loadSeriesEpisodes(deps.db, id);
  if (episodes.length === 0) {
    xtreamInfo = await hydrateSeriesEpisodes(deps, id, row);
    if (xtreamInfo) episodes = loadSeriesEpisodes(deps.db, id);
  }

  const seasons = new Map<number, Array<(typeof episodes)[number]>>();
  for (const ep of episodes) {
    const arr = seasons.get(ep.season) ?? [];
    arr.push(ep);
    seasons.set(ep.season, arr);
  }

  const genreList = xtreamInfo?.genre
    ? xtreamInfo.genre.split(/[,/|]/).map((g) => g.trim()).filter(Boolean)
    : undefined;

  const [series] = enrichItems(deps, 'series', [mapSeriesRow(row)]);
  return {
    series: series ?? mapSeriesRow(row),
    seasons: Array.from(seasons.entries())
      .sort(([a], [b]) => a - b)
      .map(([seasonNumber, eps]) => ({
        seasonNumber,
        episodes: eps.map((e) => ({
          id: e.id,
          seriesId: e.series_id,
          name: e.name,
          url: e.url,
          season: e.season,
          episode: e.episode,
          cover: e.cover,
          addedAt: e.added_at,
        })),
      })),
    plot: xtreamInfo?.plot ?? null,
    backdropUrl: xtreamInfo?.backdropUrl ?? null,
    genres: genreList,
  };
}

export function registerCatalogHandlers(ipcMain: IpcMain, deps: CatalogHandlerDeps): void {
  ipcMain.handle('catalog:list', async (_event, input: unknown) => {
    const result = CatalogListInputSchema.safeParse(input);
    if (!result.success) return invalidInput(result.error.issues);
    return { data: listCatalog(deps, result.data) };
  });

  ipcMain.handle('catalog:facets', async (_event, input: unknown) => {
    const result = CatalogFacetsInputSchema.safeParse(input);
    if (!result.success) return invalidInput(result.error.issues);
    return { data: catalogFacets(deps, result.data) };
  });

  ipcMain.handle('catalog:related', async (_event, input: unknown) => {
    const result = CatalogRelatedInputSchema.safeParse(input);
    if (!result.success) return invalidInput(result.error.issues);
    const related = relatedCatalog(deps, result.data);
    if (!related) return notFound(`${result.data.type} id ${result.data.id} not found`);
    return { data: related };
  });

  ipcMain.handle('catalog:getById', async (_event, input: unknown) => {
    const result = CatalogGetByIdInputSchema.safeParse(input);
    if (!result.success) return invalidInput(result.error.issues);
    const parsed: CatalogGetByIdInputParsed = result.data;
    if (parsed.type === 'episode') {
      const episodeRow = deps.db.prepare(`SELECT * FROM episodes WHERE id = ?`).get(parsed.id);
      if (!episodeRow) return notFound(`episode id ${parsed.id} not found`);
      return { data: mapEpisodeRow(episodeRow) };
    }
    const row = deps.db.prepare(`SELECT * FROM ${tableForType(parsed.type)} WHERE id = ?`).get(parsed.id);
    if (!row) return notFound(`${parsed.type} id ${parsed.id} not found`);
    if (parsed.type === 'series') return { data: await seriesDetail(deps, parsed.id, row) };
    const [item] = enrichItems(deps, parsed.type, [mapRowForType(parsed.type, row)]);
    return { data: item };
  });

  ipcMain.handle('catalog:groups', async (_event, input: unknown) => {
    const result = CatalogListInputSchema.pick({ type: true }).safeParse(input);
    if (!result.success) return invalidInput(result.error.issues);
    const table = tableForType(result.data.type);
    const rows = deps.db
      .prepare(
        `SELECT DISTINCT group_title FROM ${table} WHERE group_title IS NOT NULL AND group_title != '' ORDER BY group_title`,
      )
      .all() as Array<{ group_title: string }>;
    return { data: rows.map((r) => r.group_title) };
  });

  ipcMain.handle('catalog:grouped', async (_event, input: unknown) => {
    const result = CatalogGroupedInputSchema.safeParse(input);
    if (!result.success) return invalidInput(result.error.issues);
    return { data: groupedCatalog(deps, result.data) };
  });
}
