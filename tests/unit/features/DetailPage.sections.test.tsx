// @vitest-environment happy-dom
/**
 * Detail page, fichas v2: full-screen backdrop frame, section order (movie:
 * header, "Información", "Títulos similares"; series: header, seasons row —
 * or the episode row with a single season —, "Información", "Títulos
 * similares"), empty related row hidden, clean episode titles with
 * progress, Continuar / Siguiente from the saved positions and marks,
 * related, season and cast navigation.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react';

const listPositions = vi.fn();

vi.mock('react-tv-space-navigation', async () => (await import('./render-screen')).spatialNavigationMock);
vi.mock('../../../src/renderer/lib/api', async () => {
  const { mockApi } = await import('./mock-lux-api');
  return { createLuxAPI: () => mockApi };
});
vi.mock('../../../src/renderer/db/playback-resume', () => ({ listPositions: () => listPositions() }));

import { DetailPage } from '../../../src/renderer/features/detail/DetailPage';
import { item, mockApi, resetMockApi } from './mock-lux-api';
import { renderScreen } from './render-screen';
import { tmdbDetails } from '../../fixtures/tmdb-details';
import type { Episode } from '../../../src/shared/types/ipc';

const MOVIE = { ...item({ id: 1, name: 'Enemigo público' }), contentType: 'movie' };

const DETAILS = tmdbDetails({
  tmdbId: 9798,
  title: 'Enemigo público',
  overview: 'Un abogado queda en el centro de una conspiración.',
  backdropUrl: 'https://image.tmdb.org/t/p/original/enemy.jpg',
  genres: ['Acción'],
  runtime: 132,
  voteAverage: 7,
  year: 1998,
  cast: [
    { id: 2888, name: 'Will Smith', character: 'Robert Dean', profileUrl: null },
    { id: 0, name: 'Actor sin id', character: null, profileUrl: null },
  ],
  directors: [{ id: 5, name: 'Tony Scott', job: 'Director', profileUrl: null }],
});

const AANG = 'Avatar: La leyenda de Aang';
function ep(id: number, season: number, episode: number, name: string): Episode {
  return { id, seriesId: 5, name, url: '', season, episode, cover: null, addedAt: 0 };
}
const SEASON_1 = {
  seasonNumber: 1,
  episodes: [
    ep(101, 1, 1, `${AANG} - S01E01 - El muchacho en el iceberg`),
    ep(102, 1, 2, `${AANG} - S01E02 - El Avatar ha vuelto`),
    ep(105, 1, 5, `${AANG} - S01E05`),
  ],
};
const SEASON_2 = { seasonNumber: 2, episodes: [ep(201, 2, 1, `${AANG} - S02E01 - El estado Avatar`)] };
const SPECIALS = { seasonNumber: 0, episodes: [ep(1, 0, 1, `${AANG} - S00E01 - Especial`)] };
const seriesItem = { ...item({ id: 5, name: AANG }), contentType: 'series' };
const SERIES = { series: seriesItem, seasons: [SPECIALS, SEASON_2, SEASON_1] };
const SINGLE = { series: seriesItem, seasons: [SEASON_1] };

function renderDetail(path: string) {
  return renderScreen(React.createElement(DetailPage), { path, routePath: '/content/:type/:id' });
}

/** data-section of each section in document order. */
function sectionOrder(): string[] {
  return Array.from(document.querySelectorAll('[data-section]')).map((el) => el.getAttribute('data-section') ?? '');
}

beforeEach(() => {
  vi.clearAllMocks();
  resetMockApi();
  listPositions.mockResolvedValue([]);
});

describe('DetailPage — movie', () => {
  it('shows the backdrop frame and the sections in order', async () => {
    mockApi.catalog.getById.mockResolvedValue({ data: MOVIE });
    mockApi.tmdb.details.mockResolvedValue({ data: DETAILS });
    mockApi.catalog.related.mockResolvedValue({
      data: { items: [item({ id: 2, name: 'La conspiración' })], basis: 'genre' },
    });
    renderDetail('/content/movie/1');

    await waitFor(() => expect(screen.getByLabelText('Títulos similares')).toBeTruthy());
    await waitFor(() => expect(screen.getByLabelText('Reparto y equipo')).toBeTruthy());
    expect(mockApi.catalog.related).toHaveBeenCalledWith({ type: 'movie', id: 1, limit: 20 });
    expect(sectionOrder()).toEqual(['Información', 'Títulos similares']);
    expect(screen.queryByLabelText('Más como esta')).toBeNull();
    expect(screen.getByTestId('detail-backdrop').contains(document.querySelector('img[data-role="backdrop"]'))).toBe(true);
    // The header fills the visible content height.
    expect(screen.getByTestId('detail-header').className).toContain('min-h-[calc(100vh-3rem)]');
    for (const panel of screen.getAllByTestId('detail-panel')) {
      expect(panel.className).toContain('backdrop-blur-sm');
      expect(panel.className).not.toMatch(/backdrop-blur-(?:md|lg|xl)/);
    }
  });

  it('hides an empty related row', async () => {
    mockApi.catalog.getById.mockResolvedValue({ data: MOVIE });
    mockApi.tmdb.details.mockResolvedValue({ data: DETAILS });
    renderDetail('/content/movie/1');
    await waitFor(() => expect(screen.getByLabelText('Reparto y equipo')).toBeTruthy());
    await waitFor(() => expect(mockApi.catalog.related).toHaveBeenCalled());
    expect(screen.queryByLabelText('Títulos similares')).toBeNull();
    expect(sectionOrder()).toEqual(['Información']);
  });

  it('opening a related title replaces the detail', async () => {
    mockApi.catalog.getById.mockResolvedValue({ data: MOVIE });
    mockApi.catalog.related.mockResolvedValue({
      data: { items: [item({ id: 2, name: 'La conspiración' })], basis: 'genre' },
    });
    renderDetail('/content/movie/1');
    fireEvent.click(await screen.findByLabelText(/Película La conspiración/));
    expect(screen.getByTestId('location').textContent).toBe('/content/movie/2');
    await waitFor(() => expect(mockApi.catalog.getById).toHaveBeenCalledWith({ type: 'movie', id: 2 }));
  });

  it('cast and directors open the person screen; id 0 is not clickable', async () => {
    mockApi.catalog.getById.mockResolvedValue({ data: MOVIE });
    mockApi.tmdb.details.mockResolvedValue({ data: DETAILS });
    renderDetail('/content/movie/1');
    expect(await screen.findByRole('button', { name: 'Ver a Tony Scott' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Ver a Actor sin id' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Ver a Will Smith' }));
    expect(screen.getByTestId('location').textContent).toBe('/persona/2888');
  });

  it('says "Continuar" with a saved position and "En progreso" under the poster', async () => {
    listPositions.mockResolvedValue([{ id: 'movie:1', position: 600, duration: 6000, updatedAt: 1 }]);
    mockApi.catalog.getById.mockResolvedValue({ data: { ...MOVIE, cover: 'https://provider/c.jpg' } });
    renderDetail('/content/movie/1');
    const button = await screen.findByRole('button', { name: /Continuar/ });
    expect(screen.getByTestId('poster-caption').textContent).toBe('En progreso — quedan 90 min');
    fireEvent.click(button);
    expect(screen.getByTestId('location').textContent).toBe('/watch/movie/1');
  });
});

describe('DetailPage — series', () => {
  it('shows the seasons row, then "Información", then "Títulos similares"', async () => {
    mockApi.catalog.getById.mockResolvedValue({ data: SERIES });
    mockApi.tmdb.details.mockResolvedValue({ data: DETAILS });
    mockApi.catalog.related.mockResolvedValue({
      data: { items: [item({ id: 6, name: 'La leyenda de Korra', contentType: 'series' })], basis: 'genre' },
    });
    renderDetail('/content/series/5');
    await waitFor(() => expect(screen.getByLabelText('Títulos similares')).toBeTruthy());
    expect(sectionOrder()).toEqual(['Temporadas', 'Información', 'Títulos similares']);
    expect(screen.queryByLabelText('Series parecidas')).toBeNull();
  });

  it('season cards: regular seasons first, specials last; badges; open the season page', async () => {
    listPositions.mockResolvedValue([{ id: 'episode:201', position: 0, duration: 0, updatedAt: 3, watched: true }]);
    mockApi.catalog.getById.mockResolvedValue({ data: SERIES });
    mockApi.tmdb.details.mockResolvedValue({
      data: tmdbDetails({
        posterUrl: 'https://image.tmdb.org/t/p/w500/serie.jpg',
        seasons: [{ seasonNumber: 1, name: 'Libro uno', posterUrl: 'https://image.tmdb.org/t/p/w342/s1.jpg', episodeCount: 20, airYear: 2005 }],
      }),
    });
    renderDetail('/content/series/5');
    const s1 = await screen.findByLabelText('Temporada 1, 3 capítulos');
    const cards = [s1, screen.getByLabelText('Temporada 2, 1 capítulo'), screen.getByLabelText('Especiales, 1 capítulo')];
    expect(cards[0]?.compareDocumentPosition(cards[1] as Node) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(cards[1]?.compareDocumentPosition(cards[2] as Node) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // TMDB season poster, else the series poster.
    await waitFor(() => expect(s1.querySelector('img')?.getAttribute('src')).toContain('s1.jpg'));
    expect(cards[1]?.querySelector('img')?.getAttribute('src')).toContain('serie.jpg');
    expect(s1.querySelector('[data-testid="watch-badge"]')?.textContent).toBe('3');
    expect(cards[1]?.querySelector('[data-testid="watch-badge"]')?.getAttribute('data-state')).toBe('watched');

    fireEvent.click(s1);
    expect(screen.getByTestId('location').textContent).toBe('/content/series/5/temporada/1');
  });

  it('with season 1 marked watched the button reads "Siguiente: T2 E1" (spec)', async () => {
    listPositions.mockResolvedValue(
      SEASON_1.episodes.map((episode, index) => ({ id: `episode:${episode.id}`, position: 0, duration: 0, updatedAt: 10 + index, watched: true })),
    );
    mockApi.catalog.getById.mockResolvedValue({ data: SERIES });
    renderDetail('/content/series/5');
    expect(await screen.findByRole('button', { name: /Siguiente: T2 E1/ })).toBeTruthy();
    expect(screen.getByTestId('poster-caption').textContent).toBe('En progreso — T2 · E1');
  });

  it('a single season shows its episode row with clean titles and "Reproducir T1 E1"', async () => {
    mockApi.catalog.getById.mockResolvedValue({ data: SINGLE });
    renderDetail('/content/series/5');
    expect(await screen.findByText('1. El muchacho en el iceberg')).toBeTruthy();
    expect(sectionOrder()).toEqual(['Capítulos']);
    expect(screen.getByText('5. Capítulo 5')).toBeTruthy();
    expect(screen.queryByText(/S01E01/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Reproducir T1 E1/ }));
    expect(screen.getByTestId('location').textContent).toBe('/watch/episode/101');
  });

  it('continues a half-watched episode, with its progress bar', async () => {
    listPositions.mockResolvedValue([{ id: 'episode:102', position: 400, duration: 1000, updatedAt: 5 }]);
    mockApi.catalog.getById.mockResolvedValue({ data: SINGLE });
    renderDetail('/content/series/5');
    const play = await screen.findByRole('button', { name: /Continuar T1 E2/ });
    expect(screen.getByTestId('episode-progress').getAttribute('style')).toContain('40%');
    expect(screen.getByTestId('poster-caption').textContent).toBe('En progreso — T1 · E2');
    fireEvent.click(play);
    expect(screen.getByTestId('location').textContent).toBe('/watch/episode/102');
  });
});
