import type { Page } from '@playwright/test';

/**
 * Default `window.luxAPI` for browser tests that run without Electron.
 * Specs that need their own data install it with `page.addInitScript`.
 */
export async function installLuxApiMock(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const noop = async () => ({ data: undefined });
    const noopSubscription = () => () => undefined;
    const emptyCounts = { live: 0, movies: 0, series: 0, radio: 0, total: 0 };

    (window as unknown as { luxAPI: unknown }).luxAPI = {
      ingest: {
        start: async () => ({ data: { jobId: 'mock-job' } }),
        cancel: noop,
        getProgress: async () => ({ data: { phase: 'DONE', percent: 100, counts: emptyCounts } }),
        onProgress: noopSubscription,
      },
      catalog: {
        list: async () => ({ data: { items: [], total: 0 } }),
        getById: noop,
        related: async () => ({ data: { items: [], basis: 'none' } }),
      },
      enrichment: {
        getStatus: async () => ({ data: { queueLength: 0, lastEnrichedAt: null, isRunning: false } }),
      },
      epg: {
        nowNext: async () => ({ data: { items: [] } }),
      },
      tmdb: {
        setKey: async () => ({ data: { valid: false } }),
        hasKey: async () => ({ data: false }),
        clearKey: noop,
        details: async () => ({ data: null }),
        personTitles: async () => ({ data: { personId: 0, name: null, profileUrl: null, items: [] } }),
        season: async () => ({
          data: {
            status: 'not_found',
            seasonNumber: 1,
            name: null,
            overview: null,
            posterUrl: null,
            airYear: null,
            cast: [],
            episodes: [],
          },
        }),
      },
      player: {
        getSource: noop,
        reportError: noop,
        reportProgress: noop,
        getNextEpisode: async () => ({ data: null }),
      },
    };
  });
}
