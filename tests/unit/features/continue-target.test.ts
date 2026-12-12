import { describe, it, expect } from 'vitest';
import {
  continueTarget,
  firstSeasonNumber,
  isEpisodeWatched,
  isWatched,
  watchCounts,
  movieButtonLabel,
  orderedEpisodes,
  positionKey,
  progressOf,
  type SavedPosition,
  type SeasonEpisodes,
} from '../../../src/renderer/features/detail/continue-target';
import type { Episode } from '../../../src/shared/types/ipc';

function ep(id: number, season: number, episode: number): Episode {
  return { id, seriesId: 1, name: `E${episode}`, url: '', season, episode, cover: null, addedAt: 0 };
}

/** Season 1 with 20 episodes (ids 101..120), season 2 with 3 (ids 201..203). */
function seasons(withSeason2 = true): SeasonEpisodes[] {
  const s1 = Array.from({ length: 20 }, (_, i) => ep(101 + i, 1, i + 1));
  const s2 = [ep(201, 2, 1), ep(202, 2, 2), ep(203, 2, 3)];
  // Out of order on purpose: play order comes from the numbers.
  return withSeason2 ? [{ seasonNumber: 2, episodes: s2 }, { seasonNumber: 1, episodes: [...s1].reverse() }] : [{ seasonNumber: 1, episodes: s1 }];
}

function at(ratio: number, updatedAt: number, duration = 1000): SavedPosition {
  return { position: ratio * duration, duration, updatedAt };
}

function positions(entries: Array<[number, SavedPosition]>): Map<string, SavedPosition> {
  return new Map(entries.map(([id, saved]) => [positionKey('episode', id), saved]));
}

describe('continueTarget', () => {
  it('nothing watched: "Reproducir" the first episode of the lowest season', () => {
    const target = continueTarget(seasons(), new Map());
    expect(target?.label).toBe('Reproducir T1 E1');
    expect(target?.kind).toBe('play');
    expect(target?.episode.id).toBe(101);
  });

  it('S1E3 at 40 %: "Continuar T1 E3" (spec)', () => {
    const target = continueTarget(seasons(), positions([[103, at(0.4, 10)]]));
    expect(target?.label).toBe('Continuar T1 E3');
    expect(target?.episode.id).toBe(103);
    expect(target?.season).toBe(1);
  });

  it('S1E20 at 95 % with season 2: "Siguiente: T2 E1" (spec)', () => {
    const target = continueTarget(seasons(), positions([[120, at(0.95, 10)]]));
    expect(target?.label).toBe('Siguiente: T2 E1');
    expect(target?.kind).toBe('next');
    expect(target?.episode.id).toBe(201);
    expect(target?.season).toBe(2);
  });

  it('exactly 90 % counts as watched', () => {
    expect(continueTarget(seasons(), positions([[103, at(0.9, 10)]]))?.label).toBe('Siguiente: T1 E4');
    expect(continueTarget(seasons(), positions([[103, at(0.89, 10)]]))?.label).toBe('Continuar T1 E3');
  });

  it('uses the most recently saved episode, not the furthest one', () => {
    const target = continueTarget(
      seasons(),
      positions([
        [202, at(0.5, 10)],
        [105, at(0.3, 50)],
        [110, at(1, 20)],
      ]),
    );
    expect(target?.label).toBe('Continuar T1 E5');
  });

  it('ignores positions of other series and movies', () => {
    const map = new Map<string, SavedPosition>([
      ['episode:999', at(0.5, 99)],
      ['movie:103', at(0.5, 99)],
    ]);
    expect(continueTarget(seasons(), map)?.label).toBe('Reproducir T1 E1');
  });

  it('after the very last episode, plays the first one again', () => {
    expect(continueTarget(seasons(false), positions([[120, at(0.97, 10)]]))?.label).toBe('Reproducir T1 E1');
    expect(continueTarget(seasons(), positions([[203, at(0.99, 10)]]))?.label).toBe('Reproducir T1 E1');
  });

  it('a saved position without duration continues that episode', () => {
    const map = positions([[104, { position: 300, duration: 0, updatedAt: 1 }]]);
    expect(continueTarget(seasons(), map)?.label).toBe('Continuar T1 E4');
  });

  it('a position at 95 % of an unknown duration still continues (below 90 %)', () => {
    const map = positions([[104, { position: 3000, duration: Number.NaN, updatedAt: 1 }]]);
    expect(continueTarget(seasons(), map)?.label).toBe('Continuar T1 E4');
  });

  it('is null for a series without episodes', () => {
    expect(continueTarget([], new Map())).toBeNull();
    expect(continueTarget([{ seasonNumber: 1, episodes: [] }], new Map())).toBeNull();
  });
});

describe('continueTarget with specials (season 0)', () => {
  /** Specials (ids 1..2) listed first, then season 1 (ids 101..103) and season 2 (id 201). */
  function withSpecials(): SeasonEpisodes[] {
    return [
      { seasonNumber: 0, episodes: [ep(1, 0, 1), ep(2, 0, 2)] },
      { seasonNumber: 2, episodes: [ep(201, 2, 1)] },
      { seasonNumber: 1, episodes: [ep(101, 1, 1), ep(102, 1, 2), ep(103, 1, 3)] },
    ];
  }

  it('nothing watched: the first episode is from season 1, not the specials', () => {
    const target = continueTarget(withSpecials(), new Map());
    expect(target?.label).toBe('Reproducir T1 E1');
    expect(target?.episode.id).toBe(101);
  });

  it('after the last episode of the last season, does not run into season 0', () => {
    expect(continueTarget(withSpecials(), positions([[201, at(0.95, 10)]]))?.label).toBe('Reproducir T1 E1');
  });

  it('a half-watched special continues; a finished one moves to the next special, then back to T1 E1', () => {
    expect(continueTarget(withSpecials(), positions([[1, at(0.4, 10)]]))?.label).toBe('Continuar T0 E1');
    expect(continueTarget(withSpecials(), positions([[1, at(0.95, 10)]]))?.label).toBe('Siguiente: T0 E2');
    expect(continueTarget(withSpecials(), positions([[2, at(0.95, 10)]]))?.label).toBe('Reproducir T1 E1');
  });

  it('the most recent position decides between specials and regular seasons', () => {
    const map = positions([
      [1, at(0.4, 5)],
      [102, at(0.95, 9)],
    ]);
    expect(continueTarget(withSpecials(), map)?.label).toBe('Siguiente: T1 E3');
  });

  it('season 0 counts when it is the only one', () => {
    const only = [{ seasonNumber: 0, episodes: [ep(2, 0, 2), ep(1, 0, 1)] }];
    expect(continueTarget(only, new Map())?.label).toBe('Reproducir T0 E1');
    expect(continueTarget(only, positions([[1, at(0.95, 1)]]))?.label).toBe('Siguiente: T0 E2');
  });

  it('firstSeasonNumber: lowest season from 1 with episodes; 0 only when alone', () => {
    expect(firstSeasonNumber(withSpecials())).toBe(1);
    expect(firstSeasonNumber([{ seasonNumber: 0, episodes: [ep(1, 0, 1)] }])).toBe(0);
    expect(
      firstSeasonNumber([
        { seasonNumber: 0, episodes: [ep(1, 0, 1)] },
        { seasonNumber: 1, episodes: [] },
        { seasonNumber: 3, episodes: [ep(301, 3, 1)] },
      ]),
    ).toBe(3);
    expect(firstSeasonNumber([])).toBeNull();
  });
});

describe('continueTarget with watched marks', () => {
  function marked(ids: number[], from = 100): Map<string, SavedPosition> {
    return positions(ids.map((id, index) => [id, { position: 0, duration: 0, updatedAt: from + index, watched: true }]));
  }

  it('marking season 1 watched (in play order) gives "Siguiente: T2 E1" (spec)', () => {
    const ids = Array.from({ length: 20 }, (_, i) => 101 + i);
    expect(continueTarget(seasons(), marked(ids))?.label).toBe('Siguiente: T2 E1');
  });

  it('a mark counts as 100 %, even with an old partial position', () => {
    const map = positions([[103, { position: 100, duration: 1000, updatedAt: 5, watched: true }]]);
    expect(progressOf(map.get('episode:103'))).toBe(1);
    expect(continueTarget(seasons(), map)?.label).toBe('Siguiente: T1 E4');
  });

  it('skips episodes already marked ahead of the last one', () => {
    const map = new Map([...marked([104, 105], 1), ...positions([[103, at(0.95, 10)]])]);
    expect(continueTarget(seasons(), map)?.label).toBe('Siguiente: T1 E6');
  });

  it('watchCounts and isEpisodeWatched use marks and the 90 % rule', () => {
    const map = new Map([...marked([101]), ...positions([[102, at(0.95, 1)], [103, at(0.5, 2)]])]);
    const s1 = seasons(false)[0]?.episodes ?? [];
    expect(watchCounts(s1, map)).toEqual({ total: 20, watched: 2, unwatched: 18 });
    expect(isEpisodeWatched(ep(103, 1, 3), map)).toBe(false);
    expect(movieButtonLabel({ position: 600, duration: 6000, updatedAt: 1, watched: true })).toBe('Reproducir');
  });
});

describe('progress helpers', () => {
  it('progressOf is the watched share, clamped, 0 without data', () => {
    expect(progressOf(undefined)).toBe(0);
    expect(progressOf(at(0.4, 1))).toBeCloseTo(0.4);
    expect(progressOf({ position: 2000, duration: 1000, updatedAt: 1 })).toBe(1);
    expect(progressOf({ position: -5, duration: 1000, updatedAt: 1 })).toBe(0);
    expect(progressOf({ position: 5, duration: Number.NaN, updatedAt: 1 })).toBe(0);
  });

  it('isWatched from 90 %', () => {
    expect(isWatched(0.9)).toBe(true);
    expect(isWatched(0.899)).toBe(false);
  });

  it('orderedEpisodes sorts seasons and episode numbers', () => {
    expect(orderedEpisodes(seasons()).slice(18, 22).map((e) => e.episode.id)).toEqual([119, 120, 201, 202]);
  });
});

describe('movieButtonLabel', () => {
  it('says "Continuar" with a saved position not yet watched', () => {
    expect(movieButtonLabel(at(0.3, 1))).toBe('Continuar');
  });

  it('says "Reproducir" without a position or once watched', () => {
    expect(movieButtonLabel(undefined)).toBe('Reproducir');
    expect(movieButtonLabel(at(0.95, 1))).toBe('Reproducir');
    expect(movieButtonLabel({ position: 0, duration: 100, updatedAt: 1 })).toBe('Reproducir');
  });

  it('"Continuar" only below 90 %: exactly 90 % is watched', () => {
    expect(movieButtonLabel(at(0.89, 1))).toBe('Continuar');
    expect(movieButtonLabel(at(0.9, 1))).toBe('Reproducir');
  });

  it('a saved position with unknown duration counts as below 90 %', () => {
    expect(movieButtonLabel({ position: 600, duration: 0, updatedAt: 1 })).toBe('Continuar');
    expect(movieButtonLabel({ position: 600, duration: Number.NaN, updatedAt: 1 })).toBe('Continuar');
  });
});
