import { describe, it, expect, vi } from 'vitest';

vi.mock('../../../src/renderer/lib/api', () => ({ createLuxAPI: () => ({}) }));
vi.mock('react-tv-space-navigation', () => ({ SpatialNavigationFocusableView: () => null }));

import { createPollGuard } from '../../../src/renderer/queries/poll-guard';
import { bannerImage, imageUrl, posterImage } from '../../../src/renderer/lib/catalog-view';
import { liveRowTotal } from '../../../src/renderer/features/catalog/CatalogRows';
import {
  categoryLabel,
  groupFromParam,
  groupToParam,
  toGridFilters,
} from '../../../src/renderer/features/catalog/section-state';

function guard() {
  let time = 0;
  const poll = createPollGuard({ intervalMs: 4000, idleMs: 120_000, maxMs: 600_000, now: () => time });
  return { poll, advance: (ms: number) => (time += ms) };
}

describe('createPollGuard', () => {
  it('polls while pending and stops at once when nothing is pending', () => {
    const { poll } = guard();
    const key = {};
    expect(poll(key, true, 'a')).toBe(4000);
    expect(poll(key, false, '')).toBe(false);
  });

  it('stops after the idle time without change', () => {
    const { poll, advance } = guard();
    const key = {};
    expect(poll(key, true, 'a')).toBe(4000);
    advance(119_000);
    expect(poll(key, true, 'a')).toBe(4000);
    advance(1_000);
    expect(poll(key, true, 'a')).toBe(false);
    advance(4_000);
    expect(poll(key, true, 'a')).toBe(false);
  });

  it('keeps polling while the data changes, but never past the hard cap', () => {
    const { poll, advance } = guard();
    const key = {};
    poll(key, true, '0');
    for (let step = 1; step < 150; step += 1) {
      advance(4_000);
      expect(poll(key, true, String(step))).toBe(4000);
    }
    advance(4_000);
    expect(poll(key, true, 'last')).toBe(false);
  });

  it('restarts after a stop only when an outside read brings new data', () => {
    const { poll, advance } = guard();
    const key = {};
    poll(key, true, 'a');
    advance(120_000);
    expect(poll(key, true, 'a')).toBe(false);
    expect(poll(key, true, 'b')).toBe(4000);
  });
});

describe('blank images', () => {
  it('treats empty or blank strings as no image', () => {
    expect(imageUrl('')).toBeNull();
    expect(imageUrl('  ')).toBeNull();
    expect(imageUrl('https://x/a.jpg')).toBe('https://x/a.jpg');
    const base = { id: 1, name: 'X', url: '', groupTitle: null, year: null, contentType: 'movie' as const, mediaFormat: 'unknown' as const, containerExtension: '', directSource: '', httpHeaders: {} };
    expect(posterImage({ ...base, cover: '', posterUrl: '' })).toBeNull();
    expect(posterImage({ ...base, cover: 'https://c', posterUrl: '' })).toBe('https://c');
    expect(
      bannerImage({
        ...base,
        cover: '',
        enrichmentStatus: 'not_found',
        overview: null,
        posterUrl: null,
        backdropUrl: ' ',
        voteAverage: null,
        runtime: null,
        genres: [],
      }),
    ).toBeNull();
  });
});

describe('no-category group', () => {
  it('maps the empty group to a URL token and back', () => {
    expect(groupToParam('')).toBe('__none');
    expect(groupFromParam('__none')).toBe('');
    expect(groupFromParam('Acción')).toBe('Acción');
    expect(groupFromParam(null)).toBeNull();
    expect(categoryLabel('')).toBe('Sin categoría');
  });

  it('sends groupTitle "" to main for the no-category grid', () => {
    expect(
      toGridFilters({ search: '', sort: 'name', year: null, quality: null, genreId: null, group: '' }),
    ).toEqual({ sort: 'name', groupTitle: '' });
  });
});

describe('liveRowTotal', () => {
  it('uses the grouped count when the category is fully loaded', () => {
    expect(liveRowTotal(4, 4, 1)).toBe(1);
  });

  it('hides the number when only part of the category is loaded', () => {
    expect(liveRowTotal(20, 80, 6)).toBeUndefined();
  });
});
