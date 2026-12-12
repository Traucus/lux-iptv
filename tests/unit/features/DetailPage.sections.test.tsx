// @vitest-environment happy-dom
/**
 * Detail page, amendment "fichas": full-screen backdrop frame, section order
 * (movie: header, "Más como esta", Reparto, attribution; series: header,
 * episodes, "Series parecidas", Reparto, attribution), empty related row
 * hidden, clean episode titles with progress, Continue / Siguiente labels
 * from the saved positions, related and cast navigation.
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
import type { Episode, TmdbDetails } from '../../../src/shared/types/ipc';

const MOVIE = { ...item({ id: 1, name: 'Enemigo público' }), contentType: 'movie' };

const DETAILS: TmdbDetails = {
  status: 'enriched',
  tmdbId: 9798,
  title: 'Enemigo público',
  overview: 'Un abogado queda en el centro de una conspiración.',
  posterUrl: null,
  backdropUrl: 'https://image.tmdb.org/t/p/original/enemy.jpg',
  genres: ['Acción'],
  runtime: 132,
  voteAverage: 7,
  year: 1998,
  cast: [
    { id: 2888, name: 'Will Smith', character: 'Robert Dean', profileUrl: null },
    { id: 0, name: 'Actor sin id', character: null, profileUrl: null },
  ],
  trailerKey: null,
};

const AANG = 'Avatar: La leyenda de Aang';
function ep(id: number, season: number, episode: number, name: string): Episode {
  return { id, seriesId: 5, name, url: '', season, episode, cover: null, addedAt: 0 };
}
const SERIES = {
  series: { ...item({ id: 5, name: AANG }), contentType: 'series' },
  seasons: [
    {
      seasonNumber: 1,
      episodes: [
        ep(101, 1, 1, `${AANG} - S01E01 - El muchacho en el iceberg`),
        ep(102, 1, 2, `${AANG} - S01E02 - El Avatar ha vuelto`),
        ep(105, 1, 5, `${AANG} - S01E05`),
      ],
    },
    { seasonNumber: 2, episodes: [ep(201, 2, 1, `${AANG} - S02E01 - El estado Avatar`)] },
  ],
};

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

    await waitFor(() => expect(screen.getByLabelText('Más como esta')).toBeTruthy());
    await waitFor(() => expect(screen.getByLabelText('Reparto')).toBeTruthy());
    expect(mockApi.catalog.related).toHaveBeenCalledWith({ type: 'movie', id: 1, limit: 20 });
    expect(sectionOrder()).toEqual(['Más como esta', 'Reparto', 'Atribución']);
    expect(screen.getByTestId('detail-backdrop').contains(document.querySelector('img[data-role="backdrop"]'))).toBe(true);
    expect(screen.getAllByTestId('detail-panel')).toHaveLength(2);
    // Translucent with one light blur: no heavier blur over the scrolling backdrop.
    for (const panel of screen.getAllByTestId('detail-panel')) {
      expect(panel.className).toContain('backdrop-blur-sm');
      expect(panel.className).not.toMatch(/backdrop-blur-(?:md|lg|xl)/);
    }
  });

  it('hides an empty related row', async () => {
    mockApi.catalog.getById.mockResolvedValue({ data: MOVIE });
    mockApi.tmdb.details.mockResolvedValue({ data: DETAILS });
    renderDetail('/content/movie/1');
    await waitFor(() => expect(screen.getByLabelText('Reparto')).toBeTruthy());
    await waitFor(() => expect(mockApi.catalog.related).toHaveBeenCalled());
    expect(screen.queryByLabelText('Más como esta')).toBeNull();
    expect(sectionOrder()).toEqual(['Reparto', 'Atribución']);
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

  it('a cast member with a TMDB id opens the person screen; id 0 is not clickable', async () => {
    mockApi.catalog.getById.mockResolvedValue({ data: MOVIE });
    mockApi.tmdb.details.mockResolvedValue({ data: DETAILS });
    renderDetail('/content/movie/1');
    fireEvent.click(await screen.findByRole('button', { name: 'Ver a Will Smith' }));
    expect(screen.getByTestId('location').textContent).toBe('/persona/2888');
    expect(screen.queryByRole('button', { name: 'Ver a Actor sin id' })).toBeNull();
  });

  it('says "Continuar" with a saved position', async () => {
    listPositions.mockResolvedValue([{ id: 'movie:1', position: 600, duration: 6000, updatedAt: 1 }]);
    mockApi.catalog.getById.mockResolvedValue({ data: MOVIE });
    renderDetail('/content/movie/1');
    const button = await screen.findByRole('button', { name: /Continuar/ });
    fireEvent.click(button);
    expect(screen.getByTestId('location').textContent).toBe('/watch/movie/1');
  });
});

describe('DetailPage — series', () => {
  it('shows episodes before "Series parecidas", and that before the cast', async () => {
    mockApi.catalog.getById.mockResolvedValue({ data: SERIES });
    mockApi.tmdb.details.mockResolvedValue({ data: DETAILS });
    mockApi.catalog.related.mockResolvedValue({
      data: { items: [item({ id: 6, name: 'La leyenda de Korra', contentType: 'series' })], basis: 'genre' },
    });
    renderDetail('/content/series/5');
    await waitFor(() => expect(screen.getByLabelText('Series parecidas')).toBeTruthy());
    expect(sectionOrder()).toEqual(['Capítulos', 'Series parecidas', 'Reparto', 'Atribución']);
  });

  it('shows clean titles and "Reproducir T1 E1" with nothing watched', async () => {
    mockApi.catalog.getById.mockResolvedValue({ data: SERIES });
    renderDetail('/content/series/5');
    expect(await screen.findByText('1. El muchacho en el iceberg')).toBeTruthy();
    expect(screen.getByText('5. Capítulo 5')).toBeTruthy();
    expect(screen.queryByText(/S01E01/)).toBeNull();
    const play = screen.getByRole('button', { name: /Reproducir T1 E1/ });
    fireEvent.click(play);
    expect(screen.getByTestId('location').textContent).toBe('/watch/episode/101');
  });

  it('continues a half-watched episode, with its progress bar', async () => {
    listPositions.mockResolvedValue([{ id: 'episode:102', position: 400, duration: 1000, updatedAt: 5 }]);
    mockApi.catalog.getById.mockResolvedValue({ data: SERIES });
    renderDetail('/content/series/5');
    const play = await screen.findByRole('button', { name: /Continuar T1 E2/ });
    expect(screen.getByTestId('episode-progress').getAttribute('style')).toContain('40%');
    fireEvent.click(play);
    expect(screen.getByTestId('location').textContent).toBe('/watch/episode/102');
  });

  it('after the last episode of a season opens the next season and shows it', async () => {
    listPositions.mockResolvedValue([{ id: 'episode:105', position: 950, duration: 1000, updatedAt: 5 }]);
    mockApi.catalog.getById.mockResolvedValue({ data: SERIES });
    renderDetail('/content/series/5');
    expect(await screen.findByRole('button', { name: /Siguiente: T2 E1/ })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Temporada 2/ }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByText('1. El estado Avatar')).toBeTruthy();

    // The person can still pick another season; season 1 shows the watched mark.
    fireEvent.click(screen.getByRole('tab', { name: /Temporada 1/ }));
    expect(screen.getByText('5. Capítulo 5')).toBeTruthy();
    expect(screen.getAllByTestId('episode-watched')).toHaveLength(1);
  });
});
