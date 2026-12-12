/**
 * Shared window.luxAPI double for renderer screen tests (catalog navigation).
 *
 * Usage in a test file:
 *   vi.mock('../../../src/renderer/lib/api', async () => {
 *     const { mockApi } = await import('./mock-lux-api');
 *     return { createLuxAPI: () => mockApi };
 *   });
 *   import { mockApi, resetMockApi } from './mock-lux-api';
 */
import { vi } from 'vitest';
import type { EnrichedCatalogItem, TmdbDetails } from '../../../src/shared/types/ipc';
import { notFoundTmdbDetails, tmdbSeason } from '../../fixtures/tmdb-details';

export const mockApi = {
  catalog: {
    list: vi.fn(),
    getById: vi.fn(),
    groups: vi.fn(),
    grouped: vi.fn(),
    facets: vi.fn(),
    related: vi.fn(),
  },
  favorites: {
    list: vi.fn(),
    toggle: vi.fn(),
    has: vi.fn(),
  },
  ingest: {
    start: vi.fn(),
    refresh: vi.fn(),
    cancel: vi.fn(),
    getProgress: vi.fn(),
    onProgress: vi.fn(() => () => undefined),
  },
  enrichment: { getStatus: vi.fn() },
  tmdb: {
    setKey: vi.fn(),
    hasKey: vi.fn(),
    clearKey: vi.fn(),
    details: vi.fn(),
    personTitles: vi.fn(),
    season: vi.fn(),
  },
  epg: { nowNext: vi.fn() },
  config: {
    saveCredentials: vi.fn(),
    hasSource: vi.fn(),
    sourceSummary: vi.fn(),
  },
};

/** Empty catalog, no favorites, key saved, source configured. */
export function resetMockApi(): void {
  mockApi.catalog.list.mockResolvedValue({ data: { items: [], total: 0 } });
  mockApi.catalog.getById.mockResolvedValue({ error: { code: 'NOT_FOUND', message: 'missing' } });
  mockApi.catalog.groups.mockResolvedValue({ data: [] });
  mockApi.catalog.grouped.mockResolvedValue({ data: { groups: [] } });
  mockApi.catalog.facets.mockResolvedValue({
    data: { years: [], qualities: [], genres: [], pendingTmdb: 0 },
  });
  mockApi.favorites.list.mockResolvedValue({ data: { items: [] } });
  mockApi.favorites.toggle.mockResolvedValue({ data: { favorite: true } });
  mockApi.favorites.has.mockResolvedValue({ data: false });
  mockApi.ingest.refresh.mockResolvedValue({ data: { jobId: 'j1' } });
  mockApi.ingest.onProgress.mockImplementation(() => () => undefined);
  mockApi.tmdb.hasKey.mockResolvedValue({ data: true });
  mockApi.tmdb.details.mockResolvedValue({ data: notFoundDetails() });
  mockApi.tmdb.season.mockResolvedValue({ data: tmdbSeason({ status: 'not_found' }) });
  mockApi.tmdb.personTitles.mockResolvedValue({
    data: { personId: 1, name: null, profileUrl: null, items: [] },
  });
  mockApi.catalog.related.mockResolvedValue({ data: { items: [], basis: 'none' } });
  mockApi.epg.nowNext.mockResolvedValue({ data: { items: [] } });
  mockApi.config.hasSource.mockResolvedValue({ data: { configured: true } });
  mockApi.config.sourceSummary.mockResolvedValue({ data: { configured: true } });
}

export function notFoundDetails(): TmdbDetails {
  return notFoundTmdbDetails();
}

/** A catalog item as main returns it from catalog:list / catalog:grouped. */
export function item(
  overrides: Partial<EnrichedCatalogItem> & Pick<EnrichedCatalogItem, 'id' | 'name'>,
): EnrichedCatalogItem {
  return {
    url: '',
    groupTitle: null,
    cover: null,
    year: null,
    contentType: 'movie',
    mediaFormat: 'unknown',
    containerExtension: '',
    directSource: '',
    httpHeaders: {},
    enrichmentStatus: 'not_found',
    overview: null,
    posterUrl: null,
    backdropUrl: null,
    voteAverage: null,
    runtime: null,
    genres: [],
    ...overrides,
  };
}
