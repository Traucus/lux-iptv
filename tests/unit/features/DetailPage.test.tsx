// @vitest-environment happy-dom
/**
 * Detail page: asks main for tmdb:details on open; shows backdrop, synopsis,
 * genres, runtime, rating, cast and trailer when matched; without TMDB data it
 * keeps the provider data with ONE Spanish notice and never repeats the group.
 * Favorites toggle by type and name. Series episodes still play.
 */
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react';

vi.mock('react-tv-space-navigation', async () => (await import('./render-screen')).spatialNavigationMock);
vi.mock('../../../src/renderer/lib/api', async () => {
  const { mockApi } = await import('./mock-lux-api');
  return { createLuxAPI: () => mockApi };
});

import { DetailPage } from '../../../src/renderer/features/detail/DetailPage';
import { mockApi, notFoundDetails, resetMockApi } from './mock-lux-api';
import { disableIframeLoading, renderScreen } from './render-screen';
import { tmdbDetails } from '../../fixtures/tmdb-details';
import type { TmdbDetails } from '../../../src/shared/types/ipc';

const RAW_MOVIE = {
  id: 1,
  name: 'Raw Title',
  url: '',
  groupTitle: 'ESTRENOS 2024',
  cover: 'https://provider/cover.jpg',
  year: 2020,
  contentType: 'movie',
};

const MATCHED: TmdbDetails = tmdbDetails({
  tmdbId: 603,
  title: 'Matrix',
  overview: 'Un hacker descubre que la realidad es una simulación.',
  posterUrl: 'https://image.tmdb.org/t/p/w342/poster.jpg',
  backdropUrl: 'https://image.tmdb.org/t/p/original/backdrop.jpg',
  genres: ['Acción', 'Ciencia ficción'],
  runtime: 136,
  voteAverage: 8.2,
  year: 1999,
  cast: [
    { id: 6384, name: 'Keanu Reeves', character: 'Neo', profileUrl: 'https://image.tmdb.org/t/p/w185/keanu.jpg' },
    { id: 0, name: 'Carrie-Anne Moss', character: 'Trinity', profileUrl: null },
  ],
  trailerKey: 'vKQi3bBA1y8',
});

function renderDetail(path: string) {
  return renderScreen(React.createElement(DetailPage), { path, routePath: '/content/:type/:id' });
}

beforeAll(disableIframeLoading);

beforeEach(() => {
  vi.clearAllMocks();
  resetMockApi();
});

describe('DetailPage', () => {
  it('renders the invalid id state in Spanish', async () => {
    renderDetail('/content/movie/abc');
    expect(screen.getByText(/no es válido/i)).toBeTruthy();
    expect(mockApi.tmdb.details).not.toHaveBeenCalled();
  });

  it('without TMDB data shows provider data, one Spanish notice and no group', async () => {
    mockApi.catalog.getById.mockResolvedValue({ data: RAW_MOVIE });
    mockApi.tmdb.details.mockResolvedValue({ data: notFoundDetails() });
    renderDetail('/content/movie/1');

    await waitFor(() => {
      expect(screen.getAllByText('Sin datos de TMDB para este título')).toHaveLength(1);
    });
    expect(screen.getByRole('heading', { name: 'Raw Title' })).toBeTruthy();
    expect(screen.getByTestId('detail-meta').textContent).toContain('2020');
    expect(screen.queryByText(/ESTRENOS 2024/)).toBeNull();
    expect(screen.queryByText(/No enriched metadata/i)).toBeNull();
    expect(mockApi.tmdb.details).toHaveBeenCalledWith({ type: 'movie', id: 1 });
  });

  it('treats a tmdb:details error as no data', async () => {
    mockApi.catalog.getById.mockResolvedValue({ data: RAW_MOVIE });
    mockApi.tmdb.details.mockResolvedValue({ error: { code: 'NOT_FOUND', message: 'no key' } });
    renderDetail('/content/movie/1');
    await waitFor(() => {
      expect(screen.getAllByText('Sin datos de TMDB para este título')).toHaveLength(1);
    });
  });

  it('shows backdrop, synopsis, genres, runtime, rating, cast and trailer for a match', async () => {
    mockApi.catalog.getById.mockResolvedValue({ data: RAW_MOVIE });
    mockApi.tmdb.details.mockResolvedValue({ data: MATCHED });
    renderDetail('/content/movie/1');

    await waitFor(() => expect(screen.getByLabelText('Reparto y equipo')).toBeTruthy());
    expect(screen.getByTestId('movie-synopsis').textContent).toContain('realidad es una simulación');
    expect(screen.getByText('Acción')).toBeTruthy();
    expect(screen.getByTestId('detail-meta').textContent).toBe('1999 · 2 h 16 min · ★ 8.2');
    // Main returns the TMDB backdrop in `original` size; the renderer uses it as is.
    expect(document.querySelector('img[data-role="backdrop"]')?.getAttribute('src')).toBe(MATCHED.backdropUrl);
    expect(screen.getByText('Keanu Reeves')).toBeTruthy();
    expect(screen.getByText('Neo')).toBeTruthy();
    expect(screen.getByTestId('cast-initials').textContent).toBe('CM');
    expect(screen.queryByText('Sin datos de TMDB para este título')).toBeNull();
    expect(screen.getByTestId('tmdb-attribution').textContent).toContain('no está avalado ni certificado por TMDB');

    // The trailer plays inside the app, in a dialog; Esc closes it.
    fireEvent.click(screen.getByRole('button', { name: 'Tráiler' }));
    const dialog = screen.getByRole('dialog', { name: 'Tráiler de Raw Title' });
    expect(dialog.querySelector('iframe')?.getAttribute('src')).toMatch(
      /^https:\/\/www\.youtube-nocookie\.com\/embed\/vKQi3bBA1y8\?autoplay=1&rel=0&modestbranding=1&enablejsapi=1/,
    );
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Reproducir/ }));
    expect(screen.getByTestId('location').textContent).toBe('/watch/movie/1');
  });

  it('toggles the favorite by type and name', async () => {
    mockApi.catalog.getById.mockResolvedValue({ data: RAW_MOVIE });
    mockApi.favorites.has.mockResolvedValue({ data: false });
    renderDetail('/content/movie/1');

    const add = await screen.findByRole('button', { name: /Agregar a favoritos/ });
    expect(mockApi.favorites.has).toHaveBeenCalledWith({ contentType: 'movie', name: 'Raw Title' });
    mockApi.favorites.has.mockResolvedValue({ data: true });
    fireEvent.click(add);
    await waitFor(() => expect(screen.getByRole('button', { name: /En favoritos/ })).toBeTruthy());
    expect(mockApi.favorites.toggle).toHaveBeenCalledWith({ contentType: 'movie', name: 'Raw Title' });
  });

  it('Volver opens the section when there is no previous entry', async () => {
    mockApi.catalog.getById.mockResolvedValue({ data: RAW_MOVIE });
    renderDetail('/content/movie/1');
    fireEvent.click(await screen.findByRole('button', { name: /Volver/ }));
    expect(screen.getByTestId('location').textContent).toBe('/movies');
  });

  it('renders a series with two seasons as a seasons row', async () => {
    mockApi.catalog.getById.mockResolvedValue({
      data: {
        series: { id: 1, name: 'Breaking Bad', url: '', groupTitle: null, cover: null, year: 2008 },
        seasons: [
          {
            seasonNumber: 1,
            episodes: [
              { id: 100, seriesId: 1, name: 'Pilot', url: '', season: 1, episode: 1, cover: null, addedAt: 0 },
            ],
          },
          {
            seasonNumber: 2,
            episodes: [
              { id: 200, seriesId: 1, name: 'Ep2', url: '', season: 2, episode: 2, cover: null, addedAt: 0 },
            ],
          },
        ],
      },
    });
    renderDetail('/content/series/1');

    await waitFor(() => {
      expect(screen.getByLabelText('Temporada 1, 1 capítulo')).toBeTruthy();
    });
    expect(mockApi.catalog.getById).toHaveBeenCalledWith({ type: 'series', id: 1 });
    expect(mockApi.tmdb.details).toHaveBeenCalledWith({ type: 'series', id: 1 });
    expect(screen.getByLabelText('Temporada 2, 1 capítulo')).toBeTruthy();
    expect(screen.queryAllByRole('tab')).toHaveLength(0);
    expect(screen.getByTestId('detail-meta').textContent).toBe('2008 · 2 temporadas · 2 capítulos');
    expect(screen.getByRole('button', { name: /Agregar a favoritos/ })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Reproducir T1 E1/ }));
    expect(screen.getByTestId('location').textContent).toBe('/watch/episode/100');
  });

  it('renders episode numbers from the Episode DTO, not the SQLite id', async () => {
    mockApi.catalog.getById.mockResolvedValue({
      data: {
        series: { id: 1, name: 'Severance', url: '', groupTitle: null, cover: null, year: 2022 },
        seasons: [
          {
            seasonNumber: 1,
            episodes: [
              { id: 42, seriesId: 1, name: 'Defiant Jazz', url: '', season: 1, episode: 7, cover: null, addedAt: 0 },
            ],
          },
        ],
      },
    });
    renderDetail('/content/series/1');

    await waitFor(() => {
      expect(screen.getByText('7. Defiant Jazz')).toBeTruthy();
    });
    expect(screen.queryByText('42. Defiant Jazz')).toBeNull();
  });

  it('shows the Spanish error state on API failure', async () => {
    mockApi.catalog.getById.mockResolvedValue({
      error: { code: 'NOT_FOUND', message: 'Item not found' },
    });
    renderDetail('/content/movie/1');

    await waitFor(() => {
      expect(screen.getByText('No se pudo cargar el contenido.')).toBeTruthy();
    });
    expect(screen.getByRole('button', { name: 'Ir al inicio' })).toBeTruthy();
  });
});
