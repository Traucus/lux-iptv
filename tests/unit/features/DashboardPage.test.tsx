// @vitest-environment happy-dom
/**
 * Inicio (DashboardPage): items come from main already merged with TMDB.
 * Rows use sort 'recent'; the banner mixes movies and series, rotates every
 * 8 s, pauses on hover, and Play/More Info act on the slide shown.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';

vi.mock('react-tv-space-navigation', async () => (await import('./render-screen')).spatialNavigationMock);
vi.mock('../../../src/renderer/lib/api', async () => {
  const { mockApi } = await import('./mock-lux-api');
  return { createLuxAPI: () => mockApi };
});

const mockListPositions = vi.hoisted(() => vi.fn(async () => [] as Array<{ id: string }>));
vi.mock('../../../src/renderer/db/playback-resume', () => ({
  listPositions: mockListPositions,
  getPosition: vi.fn(),
  setPosition: vi.fn(),
}));

import { DashboardPage } from '../../../src/renderer/features/dashboard/DashboardPage';
import { pickFeatured } from '../../../src/renderer/features/dashboard/featured';
import { item, mockApi, resetMockApi } from './mock-lux-api';
import { renderScreen } from './render-screen';
import type { CatalogListInput, EnrichedCatalogItem } from '../../../src/shared/types/ipc';

function listBy(byType: Partial<Record<string, EnrichedCatalogItem[]>>) {
  return async (input: CatalogListInput) => {
    const items = byType[input.type] ?? [];
    return { data: { items, total: items.length } };
  };
}

const MOVIE = item({
  id: 42,
  name: 'Inception',
  contentType: 'movie',
  backdropUrl: 'https://img/inception.jpg',
  providerAddedAt: 100,
  overview: 'Un ladrón que roba secretos.',
  enrichmentStatus: 'enriched',
});
const SERIES = item({
  id: 7,
  name: 'Dark',
  contentType: 'series',
  posterUrl: 'https://img/dark.jpg',
  providerAddedAt: 200,
});

beforeEach(() => {
  vi.clearAllMocks();
  resetMockApi();
  mockListPositions.mockResolvedValue([]);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('DashboardPage', () => {
  it('shows the empty state with the action to add a source', async () => {
    renderScreen(React.createElement(DashboardPage));
    await waitFor(() => {
      expect(screen.getByText(/Te damos la bienvenida a Lux IPTV/i)).toBeTruthy();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Agregar fuente' }));
    expect(screen.getByTestId('location').textContent).toBe('/ingest');
  });

  it('asks main for recent movies and series and renders the Spanish rows', async () => {
    mockApi.catalog.list.mockImplementation(
      listBy({
        movie: [MOVIE],
        series: [SERIES],
        live: [item({ id: 3, name: 'CNN', contentType: 'live' })],
      }),
    );
    renderScreen(React.createElement(DashboardPage));
    await waitFor(() => {
      expect(screen.getByLabelText('Películas agregadas recientemente')).toBeTruthy();
    });
    expect(screen.getByLabelText('Series agregadas recientemente')).toBeTruthy();
    expect(screen.getByLabelText('Canales')).toBeTruthy();
    expect(screen.getByText('EN VIVO')).toBeTruthy();
    const calls = mockApi.catalog.list.mock.calls.map(([input]) => input as CatalogListInput);
    expect(calls).toContainEqual(expect.objectContaining({ type: 'movie', sort: 'recent' }));
    expect(calls).toContainEqual(expect.objectContaining({ type: 'series', sort: 'recent' }));
    expect(calls.some((input) => input.type === 'live')).toBe(true);
  });

  it('rows have no scrollbar (same row component as the sections)', async () => {
    mockApi.catalog.list.mockImplementation(listBy({ movie: [MOVIE] }));
    renderScreen(React.createElement(DashboardPage));
    await waitFor(() => expect(screen.getAllByTestId('category-row-track').length).toBeGreaterThan(0));
    for (const track of screen.getAllByTestId('category-row-track')) {
      expect(track.className).toContain('scrollbar-none');
    }
  });

  it('opens the series detail from More Info when the newest item is a series', async () => {
    mockApi.catalog.list.mockImplementation(listBy({ movie: [MOVIE], series: [SERIES] }));
    renderScreen(React.createElement(DashboardPage));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Más información sobre Dark' })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Más información sobre Dark' }));
    expect(screen.getByTestId('location').textContent).toBe('/content/series/7');
  });

  it('plays a movie slide and rotates every 8 s, paused while hovered', async () => {
    mockApi.catalog.list.mockImplementation(listBy({ movie: [MOVIE], series: [SERIES] }));
    renderScreen(React.createElement(DashboardPage));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Reproducir Dark' })).toBeTruthy());
    expect(screen.getAllByRole('button', { name: /Ver destacado/ })).toHaveLength(2);

    vi.useFakeTimers();
    const banner = screen.getByTestId('featured-banner');
    fireEvent.mouseEnter(banner);
    act(() => {
      vi.advanceTimersByTime(9000);
    });
    expect(screen.getByRole('button', { name: 'Reproducir Dark' })).toBeTruthy();

    fireEvent.mouseLeave(banner);
    act(() => {
      vi.advanceTimersByTime(8000);
    });
    expect(screen.getByRole('button', { name: 'Reproducir Inception' })).toBeTruthy();
    vi.useRealTimers();

    fireEvent.click(screen.getByRole('button', { name: 'Reproducir Inception' }));
    expect(screen.getByTestId('location').textContent).toBe('/watch/movie/42');
  });

  it('jumps to a slide from its dot', async () => {
    mockApi.catalog.list.mockImplementation(listBy({ movie: [MOVIE], series: [SERIES] }));
    renderScreen(React.createElement(DashboardPage));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Ver destacado 2: Inception' })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Ver destacado 2: Inception' }));
    expect(screen.getByText('Un ladrón que roba secretos.')).toBeTruthy();
  });

  it('prompts for a TMDB key without blocking the empty state (FA-08)', async () => {
    mockApi.tmdb.hasKey.mockResolvedValue({ data: false });
    renderScreen(React.createElement(DashboardPage));
    await waitFor(() => expect(screen.getByTestId('tmdb-required-banner')).toBeTruthy());
    expect(screen.getByRole('button', { name: /Agregar clave de TMDB/i })).toBeTruthy();
    expect(screen.getByText(/Te damos la bienvenida/i)).toBeTruthy();
  });

  it('loads episode resume rows into Continuar viendo (FA-09)', async () => {
    mockListPositions.mockResolvedValue([{ id: 'episode:9' }]);
    mockApi.catalog.getById.mockResolvedValue({
      data: {
        id: 9,
        name: 'Pilot',
        url: 'https://origin.example/pilot.mkv',
        groupTitle: null,
        cover: null,
        year: null,
        contentType: 'episode',
      },
    });
    renderScreen(React.createElement(DashboardPage));
    await waitFor(() => {
      expect(mockApi.catalog.getById).toHaveBeenCalledWith({ type: 'episode', id: 9 });
      expect(screen.getByLabelText('Continuar viendo')).toBeTruthy();
    });
    fireEvent.click(screen.getByLabelText(/Película Pilot/i));
    expect(screen.getByTestId('location').textContent).toBe('/watch/episode/9');
  });

  it('leaves titles marked as watched out of Continuar viendo', async () => {
    mockListPositions.mockResolvedValue([{ id: 'episode:9', watched: true }, { id: 'movie:4' }]);
    renderScreen(React.createElement(DashboardPage));
    await waitFor(() => expect(mockApi.catalog.getById).toHaveBeenCalledWith({ type: 'movie', id: 4 }));
    expect(mockApi.catalog.getById).not.toHaveBeenCalledWith({ type: 'episode', id: 9 });
  });

  it('shows the Favoritos row only when there are favorites', async () => {
    mockApi.favorites.list.mockResolvedValue({
      data: {
        items: [{ contentType: 'movie', name: 'Inception', addedAt: 1, item: MOVIE }],
      },
    });
    mockApi.catalog.list.mockImplementation(listBy({ movie: [MOVIE] }));
    renderScreen(React.createElement(DashboardPage));
    await waitFor(() => expect(screen.getByLabelText('Favoritos')).toBeTruthy());
  });
});

describe('pickFeatured', () => {
  it('mixes types by provider date and keeps only items with an image', () => {
    const noImage = item({ id: 1, name: 'Sin imagen', providerAddedAt: 999 });
    const result = pickFeatured([MOVIE, noImage], [SERIES], 5);
    expect(result.map((entry) => entry.name)).toEqual(['Dark', 'Inception']);
  });

  it('alternates undated movies and series by their own order and caps the count', () => {
    const movies = [1, 2, 3].map((id) => item({ id, name: `M${id}`, cover: 'c' }));
    const series = [1, 2, 3].map((id) => item({ id, name: `S${id}`, contentType: 'series', cover: 'c' }));
    expect(pickFeatured(movies, series, 5).map((entry) => entry.name)).toEqual(['M1', 'S1', 'M2', 'S2', 'M3']);
  });
});
