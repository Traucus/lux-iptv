import type { SqlJsCompatDb } from '../../../db/sqljs-adapter.js';
import type { CatalogItem, CatalogType, EnrichedCatalogItem } from '../../../../shared/types/ipc.js';
import {
  fetchXtreamSeriesInfo,
  type XtreamCredentials,
} from '../../../services/xtream-client.js';

/** The slice of the TMDB service the catalog reads need. */
export interface CatalogEnricher {
  enrich(type: CatalogType, items: readonly CatalogItem[]): EnrichedCatalogItem[];
  cacheName(type: 'movie' | 'series', name: string): string;
  namesWithGenre(type: 'movie' | 'series', genreId: number): Set<string>;
  /** Cache names sharing TMDB genres with the title, and how many; null when it has none. */
  genreOverlap(type: 'movie' | 'series', catalogName: string): Map<string, number> | null;
  genreFacets(
    type: 'movie' | 'series',
    catalogNames: readonly string[],
  ): { genres: Array<{ id: number; name: string }>; pending: number };
}

export interface CatalogHandlerDeps {
  db: SqlJsCompatDb;
  loadXtreamCredentials?: () => XtreamCredentials | null;
  fetchSeriesInfo?: typeof fetchXtreamSeriesInfo;
  /** TMDB enrichment. Without it items come back as `not_found` with no TMDB data. */
  enricher?: CatalogEnricher;
}

export type EpisodeRow = {
  id: number;
  series_id: number;
  name: string;
  url: string;
  season: number;
  episode: number;
  cover: string | null;
  added_at: number;
};
