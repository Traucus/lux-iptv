import {
  useInfiniteQuery,
  useQuery,
  type InfiniteData,
  type UseInfiniteQueryResult,
  type UseQueryOptions,
  type UseQueryResult,
} from '@tanstack/react-query';
import { createLuxAPI } from '../lib/api';
import { createPollGuard } from './poll-guard';
import type {
  CatalogListInput,
  CatalogListOutput,
  CatalogGetByIdInput,
  CatalogItem,
  CatalogType,
  CatalogGroupedOutput,
  CatalogFacetsOutput,
  EnrichedCatalogItem,
  SeriesDetail,
} from '../../shared/types/ipc';

const api = createLuxAPI();

/** Main enriches in the background: read again while some title is still pending. */
export const PENDING_REFETCH_MS = 4000;
export const GRID_PAGE_SIZE = 60;

export function hasPending(items: readonly EnrichedCatalogItem[] | undefined): boolean {
  return Boolean(items?.some((item) => item.enrichmentStatus === 'pending'));
}

/** Lists and details: every 4 s, stop after 2 min without change or 10 min in all. */
export const pendingPoll = createPollGuard({
  intervalMs: PENDING_REFETCH_MS,
  idleMs: 2 * 60_000,
  maxMs: 10 * 60_000,
});

/** Facets: every 16 s, stop after 2 min without the pending count changing or 5 min in all. */
export const facetsPoll = createPollGuard({
  intervalMs: PENDING_REFETCH_MS * 4,
  idleMs: 2 * 60_000,
  maxMs: 5 * 60_000,
});

function pollItems(key: object, items: readonly EnrichedCatalogItem[]): number | false {
  const signature = items.map((item) => `${item.id}:${item.enrichmentStatus}`).join(',');
  return pendingPoll(key, hasPending(items), signature);
}

function unwrap<T>(result: { data?: T; error?: { code: string; message: string } }): T {
  if (result.error) {
    throw new Error(`${result.error.code}: ${result.error.message}`);
  }
  return result.data as T;
}

/**
 * useCatalogList — fetches a paginated list of catalog items of a given type.
 * Query key: ['catalog', type, params]
 */
export function useCatalogList(
  type: CatalogType,
  params: Omit<CatalogListInput, 'type'> = {},
  options?: Partial<UseQueryOptions<CatalogListOutput>>,
): UseQueryResult<CatalogListOutput> {
  return useQuery<CatalogListOutput>({
    queryKey: ['catalog', type, params] as const,
    queryFn: async () => unwrap(await api.catalog.list({ type, ...params })),
    refetchInterval: (query) => pollItems(query, query.state.data?.items ?? []),
    ...options,
  });
}

export type CatalogGridFilters = Omit<CatalogListInput, 'type' | 'limit' | 'offset'>;

/**
 * useCatalogInfinite — the section grid: pages of 60 from main, the next one
 * requested when the person reaches the end.
 * Query key: ['catalog', type, 'infinite', filters]
 */
export function useCatalogInfinite(
  type: CatalogType,
  filters: CatalogGridFilters,
): UseInfiniteQueryResult<InfiniteData<CatalogListOutput, number>> {
  return useInfiniteQuery({
    queryKey: ['catalog', type, 'infinite', filters] as const,
    initialPageParam: 0,
    queryFn: async ({ pageParam }) =>
      unwrap(
        await api.catalog.list({ type, ...filters, limit: GRID_PAGE_SIZE, offset: pageParam }),
      ),
    getNextPageParam: (lastPage, pages) => {
      const loaded = pages.reduce((sum, page) => sum + page.items.length, 0);
      return lastPage.items.length > 0 && loaded < lastPage.total ? loaded : undefined;
    },
    refetchInterval: (query) =>
      pollItems(query, query.state.data?.pages.flatMap((page) => page.items) ?? []),
  });
}

/**
 * useContentById — fetches a single content item, or a series with seasons.
 * Query key: ['content', type, id]
 */
export function useContentById(
  type: CatalogType,
  id: number | null,
  options?: Partial<UseQueryOptions<CatalogItem | SeriesDetail>>,
): UseQueryResult<CatalogItem | SeriesDetail> {
  return useQuery<CatalogItem | SeriesDetail>({
    queryKey: ['content', type, id] as const,
    queryFn: async () => {
      if (id == null) throw new Error('Content ID required');
      const input: CatalogGetByIdInput = { type, id };
      return unwrap(await api.catalog.getById(input));
    },
    enabled: id != null,
    ...options,
  });
}

/**
 * useCatalogGroups — fetches distinct group_title values for a catalog type.
 * Query key: ['catalog-groups', type]
 */
export function useCatalogGroups(
  type: CatalogType,
  options?: Partial<UseQueryOptions<string[]>>,
): UseQueryResult<string[]> {
  return useQuery<string[]>({
    queryKey: ['catalog-groups', type] as const,
    queryFn: async () => unwrap(await api.catalog.groups({ type })),
    ...options,
  });
}

/**
 * useCatalogGrouped — fetches items grouped by group_title, with a configurable
 * limit per group. Used for the rows-by-category layout.
 * Query key: ['catalog-grouped', type, limit]
 */
export function useCatalogGrouped(
  type: CatalogType,
  limit = 20,
  options?: Partial<UseQueryOptions<CatalogGroupedOutput>>,
): UseQueryResult<CatalogGroupedOutput> {
  return useQuery<CatalogGroupedOutput>({
    queryKey: ['catalog-grouped', type, limit] as const,
    queryFn: async () => unwrap(await api.catalog.grouped({ type, limit })),
    refetchInterval: (query) =>
      pollItems(query, query.state.data?.groups.flatMap((group) => group.items) ?? []),
    ...options,
  });
}

/**
 * useCatalogFacets — years, qualities and genres present in a section, for the
 * toolbar filters. Query key: ['catalog-facets', type, groupTitle]
 */
export function useCatalogFacets(
  type: 'live' | 'movie' | 'series',
  groupTitle?: string,
): UseQueryResult<CatalogFacetsOutput> {
  return useQuery<CatalogFacetsOutput>({
    queryKey: ['catalog-facets', type, groupTitle ?? null] as const,
    queryFn: async () =>
      unwrap(await api.catalog.facets(groupTitle != null ? { type, groupTitle } : { type })),
    refetchInterval: (query) => {
      const pending = query.state.data?.pendingTmdb ?? 0;
      return facetsPoll(query, pending > 0, String(pending));
    },
  });
}
