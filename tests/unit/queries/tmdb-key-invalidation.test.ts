/**
 * Saving or clearing the TMDB key re-reads every TMDB query (details,
 * seasons, people) and the catalog; `['tmdb', 'hasKey']` is left to the
 * mutation that has just set it.
 */
import { describe, it, expect, vi } from 'vitest';
import { QueryClient } from '@tanstack/react-query';

vi.mock('../../../src/renderer/lib/api', () => ({ createLuxAPI: () => ({ tmdb: {} }) }));

import { invalidateTmdbData } from '../../../src/renderer/queries/use-tmdb-key';

describe('invalidateTmdbData', () => {
  it('invalidates every TMDB query but hasKey, and the catalog', () => {
    const qc = new QueryClient();
    const keys = [
      ['tmdb', 'details', 'movie', 1],
      ['tmdb', 'season', 5, 1],
      ['tmdb', 'person', 44],
      ['tmdb', 'hasKey'],
      ['catalog', 'related', 'movie', 1],
      ['catalog-grouped', 'movie'],
      ['catalog-facets', 'movie'],
      ['playback', 'positions'],
    ];
    for (const key of keys) qc.setQueryData(key, 'x');

    invalidateTmdbData(qc);

    const invalidated = (key: readonly unknown[]): boolean | undefined => qc.getQueryState(key)?.isInvalidated;
    expect(invalidated(['tmdb', 'details', 'movie', 1])).toBe(true);
    expect(invalidated(['tmdb', 'season', 5, 1])).toBe(true);
    expect(invalidated(['tmdb', 'person', 44])).toBe(true);
    expect(invalidated(['catalog', 'related', 'movie', 1])).toBe(true);
    expect(invalidated(['catalog-grouped', 'movie'])).toBe(true);
    expect(invalidated(['catalog-facets', 'movie'])).toBe(true);
    expect(invalidated(['tmdb', 'hasKey'])).toBe(false);
    expect(invalidated(['playback', 'positions'])).toBe(false);
  });
});
