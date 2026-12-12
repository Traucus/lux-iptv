import type { IpcResult, IngestStartInput, IngestStartOutput, IngestCancelInput, IngestProgressInput, IngestProgress, CatalogListInput, CatalogListOutput, CatalogGetByIdInput, CatalogItem, CatalogType, CatalogGroupedInput, CatalogGroupedOutput, CatalogFacetsInput, CatalogFacetsOutput, CatalogRelatedInput, CatalogRelatedOutput, TmdbPersonTitlesInput, TmdbPersonTitlesOutput, FavoriteKey, FavoritesListOutput, TmdbDetails, TmdbDetailsInput, TmdbSeasonInput, TmdbSeasonDetails,SeriesDetail, EnrichmentStatus, TmdbKeyInput, TmdbKeyOutput, EpgNowNextInput, EpgNowNextOutput, HasSource, SourceSummary, Episode } from '../../shared/types/ipc';
import type { MediaFormat } from '../../shared/types/player';
import type {
  AspectMode,
  PlayerStats,
  PlayerStatus,
  PlayerTrack,
  SurfaceRect,
} from '../../shared/player-chrome';
import type {
  PlayerGetSourceInputParsed,
  PlayerReportErrorInputParsed,
  PlayerReportProgressInputParsed,
  PlayerGetNextEpisodeInputParsed,
  PlayerPlayInputParsed,
} from '../../shared/schemas/player';

export type PlayerSourceMeta = {
  type: CatalogType;
  id: number;
  mediaFormat: MediaFormat;
  title: string;
};

export type TypedLuxAPI = {
  ingest: {
    start: (input: IngestStartInput) => Promise<IpcResult<IngestStartOutput>>;
    refresh: () => Promise<IpcResult<IngestStartOutput>>;
    cancel: (input: IngestCancelInput) => Promise<IpcResult<void>>;
    getProgress: (input: IngestProgressInput) => Promise<IpcResult<IngestProgress>>;
    onProgress: (cb: (progress: IngestProgress) => void) => () => void;
  };
  catalog: {
    list: (input: CatalogListInput) => Promise<IpcResult<CatalogListOutput>>;
    getById: (input: CatalogGetByIdInput) => Promise<IpcResult<CatalogItem | SeriesDetail>>;
    groups: (input: { type: CatalogType }) => Promise<IpcResult<string[]>>;
    grouped: (input: CatalogGroupedInput) => Promise<IpcResult<CatalogGroupedOutput>>;
    facets: (input: CatalogFacetsInput) => Promise<IpcResult<CatalogFacetsOutput>>;
    related: (input: CatalogRelatedInput) => Promise<IpcResult<CatalogRelatedOutput>>;
  };
  favorites: {
    list: () => Promise<IpcResult<FavoritesListOutput>>;
    toggle: (input: FavoriteKey) => Promise<IpcResult<{ favorite: boolean }>>;
    has: (input: FavoriteKey) => Promise<IpcResult<boolean>>;
  };
  enrichment: {
    getStatus: () => Promise<IpcResult<EnrichmentStatus>>;
  };
  epg: {
    nowNext: (input: EpgNowNextInput) => Promise<IpcResult<EpgNowNextOutput>>;
  };
  tmdb: {
    setKey: (input: TmdbKeyInput) => Promise<IpcResult<TmdbKeyOutput>>;
    hasKey: () => Promise<IpcResult<boolean>>;
    clearKey: () => Promise<IpcResult<void>>;
    details: (input: TmdbDetailsInput) => Promise<IpcResult<TmdbDetails>>;
    personTitles: (input: TmdbPersonTitlesInput) => Promise<IpcResult<TmdbPersonTitlesOutput>>;
    season: (input: TmdbSeasonInput) => Promise<IpcResult<TmdbSeasonDetails>>;
  };
  config: {
    saveCredentials: (input: CredentialsConfig) => Promise<IpcResult<{ ok: boolean }>>;
    hasSource: () => Promise<IpcResult<HasSource>>;
    sourceSummary: () => Promise<IpcResult<SourceSummary>>;
  };
  player: {
    getSource: (input: PlayerGetSourceInputParsed) => Promise<IpcResult<PlayerSourceMeta>>;
    reportError: (input: PlayerReportErrorInputParsed) => Promise<IpcResult<void>>;
    reportProgress: (input: PlayerReportProgressInputParsed) => Promise<IpcResult<void>>;
    getNextEpisode: (input: PlayerGetNextEpisodeInputParsed) => Promise<IpcResult<Episode | null>>;
    play: (
      input: PlayerPlayInputParsed,
    ) => Promise<IpcResult<{ engine: 'libmpv'; streamFormat?: 'ts' | 'hls' }>>;
    stop: () => Promise<IpcResult<{ stopped: true }>>;
    setPaused: (input: { paused: boolean }) => Promise<IpcResult<{ paused: boolean }>>;
    setSurface: (input: SurfaceRect) => Promise<IpcResult<true>>;
    getTracks: () => Promise<IpcResult<{ audio: PlayerTrack[]; subtitles: PlayerTrack[] }>>;
    setAudioTrack: (input: { aid: number }) => Promise<IpcResult<true>>;
    setSubtitleTrack: (input: { sid: number }) => Promise<IpcResult<true>>;
    setAspect: (input: { mode: AspectMode }) => Promise<IpcResult<true>>;
    /** `null` when the person cancels the native dialog. */
    pickSubtitle: () => Promise<IpcResult<{ name: string } | null>>;
    seek: (input: { time: number }) => Promise<IpcResult<true>>;
    getStatus: () => Promise<IpcResult<PlayerStatus>>;
    getStats: () => Promise<IpcResult<PlayerStats>>;
    setFullScreen: (input: { fullscreen: boolean }) => Promise<IpcResult<{ fullscreen: boolean }>>;
  };
};

export interface CredentialsConfig {
  source: 'xtream' | 'm3u';
  server?: string;
  username?: string;
  password?: string;
  listName?: string;
  url?: string;
}

/**
 * Creates a typed API wrapper over window.luxAPI.
 * Should be called in the renderer process only.
 */
export function createLuxAPI(): TypedLuxAPI {
  const w = globalThis as { window?: { luxAPI?: unknown } };
  const raw = w.window?.luxAPI as TypedLuxAPI | undefined;

  if (!raw) {
    throw new Error('window.luxAPI is not available. Are you in the renderer process?');
  }

  return raw;
}
