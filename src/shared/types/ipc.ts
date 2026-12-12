import type { QualityTag } from '../catalog-naming.js';

// ─── Episode (series detail payload) ──────────────────────────────────────────
export type Episode = {
  id: number;
  seriesId: number;
  name: string;
  url: string;
  season: number;
  episode: number;
  cover: string | null;
  addedAt: number;
};

// ─── Enriched CatalogItem (after merging TMDB enrichment from IndexedDB) ──────
// The renderer computes enrichmentStatus from the IndexedDB enrichment record
// (content_enrichment store). The catalog schema in SQLite does NOT carry
// enrichment state — it lives alongside the TMDB payload in IndexedDB.
export type CatalogEnrichmentStatus = 'pending' | 'enriched' | 'not_found' | 'error';

export interface EnrichedCatalogItem extends CatalogItem {
  enrichmentStatus: CatalogEnrichmentStatus;
  overview: string | null;
  posterUrl: string | null;
  backdropUrl: string | null;
  voteAverage: number | null;
  runtime: number | null;
  genres: string[];
}

// ─── Error Codes ──────────────────────────────────────────────────────────────
export const ErrorCodes = [
  'INVALID_INPUT',
  'NOT_FOUND',
  'DB_CORRUPTED',
  'INGEST_IN_PROGRESS',
  'AUTH_FAILED',
  'NETWORK',
  'TMDB_RATE_LIMIT',
  'INTERNAL',
] as const;

export type ErrorCode = (typeof ErrorCodes)[number];

// ─── IPC Response Types ───────────────────────────────────────────────────────
export type IpcSuccess<T> = { data: T; error?: undefined };
export type IpcError = { data?: undefined; error: { code: ErrorCode; message: string; details?: unknown } };
export type IpcResult<T> = IpcSuccess<T> | IpcError;

// ─── Ingest ───────────────────────────────────────────────────────────────────
export type IngestSource = 'xtream' | 'm3u';

export type IngestStartInput = {
  source: IngestSource;
  credentials?: { server: string; username: string; password: string };
  url?: string;
  listName: string;
};

export type IngestStartOutput = { jobId: string };

export type HasSource = { configured: boolean };

export type SourceSummary = {
  configured: boolean;
  listName?: string;
  source?: IngestSource;
  /** Hostname only. Never username or password. */
  host?: string;
};

export type IngestCancelInput = { jobId: string };

export type IngestProgressInput = { jobId: string };

export type IngestProgress = {
  phase: string;
  percent: number;
  counts: { live: number; movies: number; series: number; radio: number; total: number };
  message?: string;
};

// ─── Catalog ──────────────────────────────────────────────────────────────────
export type CatalogType = 'live' | 'movie' | 'series' | 'episode';

/** recent: provider added date desc, then import order desc. year: desc. */
export type CatalogSort = 'recent' | 'name' | 'year';

export type CatalogListInput = {
  type: CatalogType;
  limit?: number;
  offset?: number;
  search?: string;
  groupTitle?: string;
  sort?: CatalogSort;
  year?: number;
  quality?: QualityTag;
  /** TMDB genre id (movies and series only). */
  genreId?: number;
};

/** Items always carry TMDB fields; live channels come back as not_found. */
export type CatalogListOutput = {
  items: EnrichedCatalogItem[];
  total: number;
};

export type CatalogFacetsInput = { type: 'live' | 'movie' | 'series'; groupTitle?: string };

export type CatalogFacetsOutput = {
  /** Distinct `title_year` values, newest first. */
  years: number[];
  /** Distinct quality tags present, in QUALITY_ORDER. */
  qualities: QualityTag[];
  /** Spanish TMDB genres present among enriched items. Empty for live. */
  genres: Array<{ id: number; name: string }>;
  /** Items of the section (or category) that have no TMDB result yet. */
  pendingTmdb: number;
};

export type CatalogGroupedInput = {
  type: CatalogType;
  limit?: number;
};

// ─── Favorites ────────────────────────────────────────────────────────────────
export type FavoriteContentType = 'live' | 'movie' | 'series';

export type FavoriteKey = { contentType: FavoriteContentType; name: string };

export type FavoriteEntry = FavoriteKey & {
  addedAt: number;
  /** Current catalog row with that type and name, or null when unavailable. */
  item: EnrichedCatalogItem | null;
};

export type FavoritesListOutput = { items: FavoriteEntry[] };

// ─── TMDB details (detail page) ───────────────────────────────────────────────
export type TmdbCastMember = {
  /** TMDB person id; links to the person screen. 0 when unknown (details cached before ids were stored): not clickable. */
  id: number;
  name: string;
  character: string | null;
  profileUrl: string | null;
};

export type TmdbPersonTitlesInput = { personId: number };

export type TmdbPersonTitlesOutput = {
  personId: number;
  name: string | null;
  profileUrl: string | null;
  /** Catalog movies and series where the person acts, enriched titles only. */
  items: EnrichedCatalogItem[];
};

// ─── Related titles (detail page) ────────────────────────────────────────────
export type CatalogRelatedInput = { type: 'movie' | 'series'; id: number; limit?: number };

export type CatalogRelatedOutput = {
  items: EnrichedCatalogItem[];
  /** 'genre' when matched by TMDB genres, 'group' when by provider category. */
  basis: 'genre' | 'group' | 'none';
};

export type TmdbDetails = {
  status: CatalogEnrichmentStatus;
  tmdbId: number | null;
  title: string | null;
  overview: string | null;
  posterUrl: string | null;
  backdropUrl: string | null;
  genres: string[];
  /** Minutes: movie runtime or typical episode run time. */
  runtime: number | null;
  voteAverage: number | null;
  year: number | null;
  cast: TmdbCastMember[];
  /** YouTube video id, 11 characters. */
  trailerKey: string | null;
  // ── v2 fields (fichas v2). Null / [] when TMDB has no value. ──
  tagline: string | null;
  voteCount: number | null;
  /** Age rating: Chile's certification, else the United States'. */
  ageRating: string | null;
  originalTitle: string | null;
  /** Spanish language name, e.g. "Inglés". */
  originalLanguage: string | null;
  /** Spanish country names. */
  countries: string[];
  /** Movie: ISO date of the release (primary). */
  releaseDate: string | null;
  /** Movie only. */
  directors: TmdbCrewMember[];
  writers: TmdbCrewMember[];
  /** Series only. */
  creators: TmdbCrewMember[];
  networks: string[];
  /** Series: 'En emisión' | 'Finalizada' | 'Cancelada' | other Spanish label. */
  seriesStatus: string | null;
  firstAirYear: number | null;
  lastAirYear: number | null;
  totalEpisodes: number | null;
  seasons: TmdbSeasonSummary[];
};

export type TmdbCrewMember = { id: number; name: string; job: string | null; profileUrl: string | null };

export type TmdbSeasonSummary = {
  seasonNumber: number;
  name: string | null;
  posterUrl: string | null;
  episodeCount: number | null;
  airYear: number | null;
};

export type TmdbDetailsInput = { type: 'movie' | 'series'; id: number };

// ─── TMDB season (season page) ────────────────────────────────────────────────
/** `seriesId` is the catalog series id (not the TMDB id). */
export type TmdbSeasonInput = { seriesId: number; season: number };

export type TmdbSeasonEpisode = {
  episodeNumber: number;
  /** Null when TMDB has only a generic name ("Episodio 3"). */
  name: string | null;
  overview: string | null;
  stillUrl: string | null;
  /** Minutes. */
  runtime: number | null;
};

export type TmdbSeasonDetails = {
  status: CatalogEnrichmentStatus;
  seasonNumber: number;
  name: string | null;
  overview: string | null;
  posterUrl: string | null;
  airYear: number | null;
  cast: TmdbCastMember[];
  episodes: TmdbSeasonEpisode[];
};

export type CatalogGroupedOutput = {
  groups: Array<{
    title: string;
    count: number;
    items: EnrichedCatalogItem[];
  }>;
};

export type CatalogGetByIdInput = {
  type: CatalogType;
  id: number;
};

export type CatalogItem = {
  id: number;
  name: string;
  url: string;
  groupTitle: string | null;
  cover: string | null;
  year: number | null;
  contentType: 'live' | 'movie' | 'series' | 'episode';
  mediaFormat: 'hls' | 'mp4' | 'dash' | 'ts' | 'unknown';
  /** Real container extension (mkv, mp4, m3u8). Empty when unknown. */
  containerExtension: string;
  /** Usable origin direct source when present. Empty otherwise. */
  directSource: string;
  /**
   * Per-stream HTTP request hints in canonical wire format (header name → value).
   * `{}` when the source did not provide any overrides. Main passes them to
   * libmpv in `player:play`.
   */
  httpHeaders: Record<string, string>;
  /** Provider "added" date in Unix seconds; null for M3U or unknown. */
  providerAddedAt?: number | null;
  /** Provider year or year written in the name. */
  titleYear?: number | null;
  /** Quality tag written in the name. */
  quality?: QualityTag | null;
};

export type SeriesDetail = {
  series: CatalogItem;
  seasons: Array<{
    seasonNumber: number;
    episodes: Episode[];
  }>;
  /** Xtream get_series_info plot; not TMDB. */
  plot?: string | null;
  backdropUrl?: string | null;
  genres?: string[];
};

// ─── Enrichment ───────────────────────────────────────────────────────────────
export type EnrichmentStatus = {
  queueLength: number;
  lastEnrichedAt: number | null;
  isRunning: boolean;
};

// ─── TMDB ─────────────────────────────────────────────────────────────────────
export type TmdbKeyInput = { key: string };
export type TmdbKeyOutput = { valid: boolean };

export type EpgNowNextInput = { channelIds: number[] };
export type EpgProgrammeSummary = { title: string; startAt?: number; endAt?: number };
export type EpgNowNextItem = {
  channelId: number;
  now: { title: string; endAt: number } | null;
  next: { title: string; startAt: number } | null;
};
export type EpgNowNextOutput = { items: EpgNowNextItem[] };

// ─── LuxAPI Interface ─────────────────────────────────────────────────────────
export interface LuxAPI {
  // Ingest
  'ingest:start': (input: IngestStartInput) => Promise<IpcResult<IngestStartOutput>>;
  'ingest:refresh': () => Promise<IpcResult<IngestStartOutput>>;
  'ingest:cancel': (input: IngestCancelInput) => Promise<IpcResult<void>>;
  'ingest:getProgress': (input: IngestProgressInput) => Promise<IpcResult<IngestProgress>>;
  'ingest:onProgress': (cb: (progress: IngestProgress) => void) => () => void;

  // Catalog
  'catalog:list': (input: CatalogListInput) => Promise<IpcResult<CatalogListOutput>>;
  'catalog:getById': (input: CatalogGetByIdInput) => Promise<IpcResult<CatalogItem | SeriesDetail>>;

  // Enrichment
  'enrichment:getStatus': () => Promise<IpcResult<EnrichmentStatus>>;

  // TMDB
  'tmdb:setKey': (input: TmdbKeyInput) => Promise<IpcResult<TmdbKeyOutput>>;
  'tmdb:hasKey': () => Promise<IpcResult<boolean>>;
  'tmdb:clearKey': () => Promise<IpcResult<void>>;
  'tmdb:details': (input: TmdbDetailsInput) => Promise<IpcResult<TmdbDetails>>;
  'tmdb:personTitles': (input: TmdbPersonTitlesInput) => Promise<IpcResult<TmdbPersonTitlesOutput>>;

  // Catalog facets, related titles and favorites
  'catalog:facets': (input: CatalogFacetsInput) => Promise<IpcResult<CatalogFacetsOutput>>;
  'catalog:related': (input: CatalogRelatedInput) => Promise<IpcResult<CatalogRelatedOutput>>;
  'favorites:list': () => Promise<IpcResult<FavoritesListOutput>>;
  'favorites:toggle': (input: FavoriteKey) => Promise<IpcResult<{ favorite: boolean }>>;
  'favorites:has': (input: FavoriteKey) => Promise<IpcResult<boolean>>;

  // TMDB season page
  'tmdb:season': (input: TmdbSeasonInput) => Promise<IpcResult<TmdbSeasonDetails>>;

  // EPG
  'epg:nowNext': (input: EpgNowNextInput) => Promise<IpcResult<EpgNowNextOutput>>;

  // Config (F2 vault — renderer must not call loadCredentials)
  'config:hasSource': () => Promise<IpcResult<HasSource>>;
  'config:sourceSummary': () => Promise<IpcResult<SourceSummary>>;
}
