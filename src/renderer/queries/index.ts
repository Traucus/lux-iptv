// ─── Query hooks barrel ───────────────────────────────────────────────────────

export {
  useCatalogList,
  useCatalogInfinite,
  useCatalogGrouped,
  useCatalogGroups,
  useCatalogFacets,
  useContentById,
} from './use-catalog';
export { useStartIngest, useCancelIngest, useIngestProgress, type IngestJobSnapshot } from './use-ingest';
export { useHasSource, useSourceSummary } from './use-source';
export { useEnrichmentStatus } from './use-enrichment';
export { useTmdbKey, useSetTmdbKey, useClearTmdbKey } from './use-tmdb-key';
export { useFavorites, useFavoriteKeys, useIsFavorite, useToggleFavorite } from './use-favorites';
export { useTmdbDetails } from './use-tmdb-details';
export { useRelated } from './use-related';
export { usePersonTitles } from './use-person-titles';
export { usePlaybackPositions } from './use-playback-positions';
export { useMarkWatched } from './use-watched';
export { useTmdbSeason } from './use-tmdb-season';
