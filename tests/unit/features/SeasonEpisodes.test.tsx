// @vitest-environment happy-dom
/**
 * SeasonEpisodes default tab: with nothing watched it opens on the lowest
 * season numbered 1 or more; season 0 (specials) only when it is the only one.
 */
import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { render, screen } from '@testing-library/react';

vi.mock('react-tv-space-navigation', async () => (await import('./render-screen')).spatialNavigationMock);
vi.mock('../../../src/renderer/lib/api', async () => {
  const { mockApi } = await import('./mock-lux-api');
  return { createLuxAPI: () => mockApi };
});

import { SeasonEpisodes, type SeasonEpisodesProps } from '../../../src/renderer/features/detail/SeasonEpisodes';
import type { Episode } from '../../../src/shared/types/ipc';

function ep(id: number, season: number, episode: number): Episode {
  return { id, seriesId: 1, name: `Episodio ${id}`, url: '', season, episode, cover: null, addedAt: 0 };
}

function show(seasons: SeasonEpisodesProps['seasons'], focus: SeasonEpisodesProps['focus'] = null): void {
  render(React.createElement(SeasonEpisodes, { seasons, seriesName: 'Serie', positions: new Map(), focus }));
}

function selectedTab(): string | null {
  const tab = screen.getAllByRole('tab').find((el) => el.getAttribute('aria-selected') === 'true');
  return tab?.textContent ?? null;
}

describe('SeasonEpisodes default season', () => {
  it('opens on season 1, not on the specials, when nothing is watched', () => {
    show([
      { seasonNumber: 0, episodes: [ep(1, 0, 1)] },
      { seasonNumber: 1, episodes: [ep(101, 1, 1)] },
      { seasonNumber: 2, episodes: [ep(201, 2, 1)] },
    ]);
    expect(selectedTab()).toMatch(/^Temporada 1/);
    expect(screen.getByText(/Episodio 101/)).toBeTruthy();
    expect(screen.queryByText(/Episodio 1$/)).toBeNull();
  });

  it('shows season 0 without tabs when it is the only one', () => {
    show([{ seasonNumber: 0, episodes: [ep(1, 0, 1)] }]);
    // A single season needs no tabs: its episodes are shown directly (fichas v2).
    expect(screen.queryAllByRole('tab')).toHaveLength(0);
    expect(screen.getByText(/Episodio 1$/)).toBeTruthy();
  });

  it('follows the focus when there is one', () => {
    show(
      [
        { seasonNumber: 0, episodes: [ep(1, 0, 1)] },
        { seasonNumber: 1, episodes: [ep(101, 1, 1)] },
      ],
      { season: 0, episodeId: 1 },
    );
    expect(selectedTab()).toMatch(/^Temporada 0/);
  });
});
