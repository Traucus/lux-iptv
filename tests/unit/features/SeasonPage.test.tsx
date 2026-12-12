// @vitest-environment happy-dom
/**
 * Season page (/content/series/:id/temporada/:n, fichas v2): compact header
 * (name, year, counts, overview, Continuar for this season, mark the season,
 * other seasons, link back), the grid of episodes merged with `tmdb:season`
 * by number (generic names fall back to the provider title), progress and
 * marks, per-episode mark control and the season cast. Without TMDB the
 * page shows the provider data.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import React from 'react';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';

const listPositions = vi.fn();
const markWatchedMany = vi.fn();

vi.mock('react-tv-space-navigation', async () => (await import('./render-screen')).spatialNavigationMock);
vi.mock('../../../src/renderer/lib/api', async () => {
  const { mockApi } = await import('./mock-lux-api');
  return { createLuxAPI: () => mockApi };
});
vi.mock('../../../src/renderer/db/playback-resume', () => ({
  listPositions: () => listPositions(),
  markWatchedMany: (...args: unknown[]) => markWatchedMany(...args),
}));

import { SeasonPage } from '../../../src/renderer/features/season/SeasonPage';
import { sectionForPath } from '../../../src/renderer/features/shell/navigation';
import { item, mockApi, resetMockApi } from './mock-lux-api';
import { renderScreen } from './render-screen';
import { tmdbDetails, tmdbSeason } from '../../fixtures/tmdb-details';
import type { Episode } from '../../../src/shared/types/ipc';

const NAME = 'Avatar';
function ep(id: number, season: number, episode: number, name: string, cover: string | null = null): Episode {
  return { id, seriesId: 5, name, url: '', season, episode, cover, addedAt: 0 };
}
const SERIES = {
  series: { ...item({ id: 5, name: NAME, cover: 'https://provider/serie.jpg' }), contentType: 'series' },
  seasons: [
    {
      seasonNumber: 1,
      episodes: [
        ep(103, 1, 3, `${NAME} - S01E03 - El regreso`),
        ep(101, 1, 1, `${NAME} - S01E01 - El muchacho`, 'https://provider/e1.jpg'),
        ep(102, 1, 2, `${NAME} - S01E02`),
      ],
    },
    { seasonNumber: 2, episodes: [ep(201, 2, 1, `${NAME} - S02E01 - Otro`)] },
    { seasonNumber: 0, episodes: [ep(1, 0, 1, `${NAME} - S00E01 - Especial`)] },
  ],
};

const SEASON = tmdbSeason({
  name: 'Libro uno: Agua',
  overview: 'Aang despierta tras cien años.',
  airYear: 2005,
  posterUrl: 'https://image.tmdb.org/t/p/w342/s1.jpg',
  cast: [{ id: 44, name: 'Zach Tyler', character: 'Aang', profileUrl: null }],
  episodes: [
    { episodeNumber: 1, name: 'El chico del iceberg', overview: 'Katara y Sokka lo encuentran.', stillUrl: 'https://image.tmdb.org/t/p/w300/e1.jpg', runtime: 24 },
    { episodeNumber: 2, name: null, overview: null, stillUrl: null, runtime: 23 },
    { episodeNumber: 3, name: 'Episodio 3', overview: null, stillUrl: null, runtime: null },
  ],
});

function renderSeason(path = '/content/series/5/temporada/1') {
  return renderScreen(React.createElement(SeasonPage), { path, routePath: '/content/series/:id/temporada/:n' });
}

function card(number: number): HTMLElement {
  const target = screen.getAllByTestId('season-episode').find((el) => within(el).queryByLabelText(new RegExp(`^Capítulo ${number}:`)));
  if (!target) throw new Error(`card ${number} not found`);
  return target;
}

beforeEach(() => {
  vi.clearAllMocks();
  resetMockApi();
  listPositions.mockResolvedValue([]);
  markWatchedMany.mockResolvedValue(undefined);
  mockApi.catalog.getById.mockResolvedValue({ data: SERIES });
});

describe('SeasonPage with TMDB', () => {
  beforeEach(() => {
    mockApi.tmdb.season.mockResolvedValue({ data: SEASON });
    mockApi.tmdb.details.mockResolvedValue({ data: tmdbDetails({ backdropUrl: 'https://image.tmdb.org/t/p/original/b.jpg' }) });
  });

  it('merges TMDB by episode number, with the provider name for generic or missing ones', async () => {
    listPositions.mockResolvedValue([
      { id: 'episode:101', position: 0, duration: 0, updatedAt: 1, watched: true },
      { id: 'episode:102', position: 600, duration: 1380, updatedAt: 2 },
    ]);
    renderSeason();
    expect(await screen.findByRole('heading', { name: 'Libro uno: Agua' })).toBeTruthy();
    expect(mockApi.tmdb.season).toHaveBeenCalledWith({ seriesId: 5, season: 1 });
    await waitFor(() => expect(screen.getByTestId('season-meta').textContent).toBe('2005 · 3 capítulos · 1 visto'));
    expect(screen.getByTestId('season-overview').textContent).toBe('Aang despierta tras cien años.');
    expect(document.querySelector('img[data-role="season-poster"]')?.getAttribute('src')).toContain('s1.jpg');

    const titles = screen.getAllByTestId('season-episode').map((el) => el.querySelector('p')?.textContent);
    expect(titles).toEqual(['El chico del iceberg', 'Capítulo 2', 'El regreso']);
    expect(within(card(1)).getByText('Capítulo 1 · 24 min')).toBeTruthy();
    expect(within(card(1)).getByTestId('episode-watched')).toBeTruthy();
    expect(card(1).querySelector('img')?.getAttribute('src')).toContain('w300/e1.jpg');
    expect(within(card(2)).getByText('Capítulo 2 · quedan 13 min')).toBeTruthy();
    expect(within(card(2)).getByTestId('episode-progress').getAttribute('style')).toContain('43%');
    expect(within(card(3)).getByText('Capítulo 3')).toBeTruthy();
    expect(screen.getByLabelText('Reparto de la temporada')).toBeTruthy();
    // TMDB data on the page: the attribution is its last line.
    expect(screen.getByTestId('tmdb-attribution').textContent).toContain('no está avalado ni certificado por TMDB');
  });

  it('continues within the season and plays the episode', async () => {
    listPositions.mockResolvedValue([
      { id: 'episode:102', position: 400, duration: 1000, updatedAt: 5 },
      { id: 'episode:201', position: 100, duration: 1000, updatedAt: 9 },
    ]);
    renderSeason();
    fireEvent.click(await screen.findByRole('button', { name: /Continuar T1 E2/ }));
    expect(screen.getByTestId('location').textContent).toBe('/watch/episode/102');
  });

  it('marks one episode and the whole season, then reads the positions again', async () => {
    renderSeason();
    fireEvent.click(await screen.findByRole('button', { name: 'Marcar capítulo 3 como visto' }));
    // One episode is a single mark: it does not move Continuar.
    await waitFor(() => expect(markWatchedMany).toHaveBeenCalledWith([{ type: 'episode', id: 103 }], true, false));
    await waitFor(() => expect(listPositions).toHaveBeenCalledTimes(2));

    fireEvent.click(screen.getByRole('button', { name: 'Marcar temporada como vista' }));
    await waitFor(() =>
      expect(markWatchedMany).toHaveBeenLastCalledWith(
        [
          { type: 'episode', id: 101 },
          { type: 'episode', id: 102 },
          { type: 'episode', id: 103 },
        ],
        true,
        true,
      ),
    );
  });

  it('a watched season offers to unmark it, and the episode control unmarks', async () => {
    listPositions.mockResolvedValue(
      [101, 102, 103].map((id, index) => ({ id: `episode:${id}`, position: 0, duration: 0, updatedAt: index, watched: true })),
    );
    renderSeason();
    const toggle = await screen.findByRole('button', { name: /Temporada vista/ });
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Marcar capítulo 1 como no visto' }));
    await waitFor(() => expect(markWatchedMany).toHaveBeenCalledWith([{ type: 'episode', id: 101 }], false, false));
  });

  it('links to the other seasons (specials last) and back to the series', async () => {
    renderSeason();
    const nav = within(await screen.findByRole('navigation', { name: 'Otras temporadas' }));
    expect(nav.getAllByRole('button').map((el) => el.textContent)).toEqual(['Temporada 1', 'Temporada 2', 'Especiales']);
    fireEvent.click(nav.getByRole('button', { name: 'Temporada 2' }));
    expect(screen.getByTestId('location').textContent).toBe('/content/series/5/temporada/2');
    fireEvent.click(await screen.findByRole('button', { name: `‹ ${NAME}` }));
    expect(screen.getByTestId('location').textContent).toBe('/content/series/5');
  });
});

describe('SeasonPage without TMDB', () => {
  it('shows the provider data: generic name, clean titles, provider covers, no cast', async () => {
    renderSeason();
    expect(await screen.findByRole('heading', { name: 'Temporada 1' })).toBeTruthy();
    const titles = screen.getAllByTestId('season-episode').map((el) => el.querySelector('p')?.textContent);
    expect(titles).toEqual(['El muchacho', 'Capítulo 2', 'El regreso']);
    expect(card(1).querySelector('img')?.getAttribute('src')).toBe('https://provider/e1.jpg');
    expect(screen.getByTestId('season-meta').textContent).toBe('3 capítulos · 0 vistos');
    expect(screen.queryByLabelText('Reparto de la temporada')).toBeNull();
    expect(screen.getByRole('button', { name: /Reproducir T1 E1/ })).toBeTruthy();
    expect(screen.queryByTestId('tmdb-attribution')).toBeNull();
  });

  it('a season that is not in the list, and an invalid one, say so', async () => {
    renderSeason('/content/series/5/temporada/9');
    expect(await screen.findByText('Esta temporada no está en tu lista.')).toBeTruthy();
  });

  it('an invalid season number says so', () => {
    renderSeason('/content/series/5/temporada/x');
    expect(screen.getByText('La temporada no es válida.')).toBeTruthy();
  });

  it('lights "Series" in the sidebar', () => {
    expect(sectionForPath('/content/series/5/temporada/2')).toBe('series');
  });
});
