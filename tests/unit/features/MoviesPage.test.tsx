// @vitest-environment happy-dom
/**
 * Películas / Series sections: rows by category with nothing chosen; search
 * (debounced, run in main over the whole section), category list, sort, year,
 * quality and genre switch to the paginated grid; clearing returns the rows.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react';

vi.mock('react-tv-space-navigation', async () => (await import('./render-screen')).spatialNavigationMock);
vi.mock('../../../src/renderer/lib/api', async () => {
  const { mockApi } = await import('./mock-lux-api');
  return { createLuxAPI: () => mockApi };
});

import { MoviesPage } from '../../../src/renderer/features/movies/MoviesPage';
import { SeriesPage } from '../../../src/renderer/features/series/SeriesPage';
import { item, mockApi, resetMockApi } from './mock-lux-api';
import { renderScreen } from './render-screen';
import type { CatalogListInput } from '../../../src/shared/types/ipc';

const MATRIX = item({
  id: 7,
  name: 'The Matrix',
  groupTitle: 'Action',
  cover: 'http://m3u.example/cover.jpg',
  posterUrl: 'https://image.tmdb.org/t/p/w342/matrix.jpg',
  enrichmentStatus: 'enriched',
  year: 1999,
});

function lastListInput(): CatalogListInput {
  const calls = mockApi.catalog.list.mock.calls;
  return calls[calls.length - 1]?.[0] as CatalogListInput;
}

beforeEach(() => {
  vi.clearAllMocks();
  resetMockApi();
  mockApi.catalog.grouped.mockResolvedValue({
    data: { groups: [{ title: 'Action', count: 30, items: [MATRIX] }] },
  });
  mockApi.catalog.groups.mockResolvedValue({ data: ['Action', 'SERIES ANIME'] });
  mockApi.catalog.list.mockResolvedValue({ data: { items: [MATRIX], total: 1 } });
  mockApi.catalog.facets.mockResolvedValue({
    data: {
      years: [2019, 1999],
      qualities: ['4K', 'HD'],
      genres: [{ id: 28, name: 'Acción' }],
      pendingTmdb: 12,
    },
  });
});

describe('MoviesPage', () => {
  it('shows rows by category with TMDB posters from main', async () => {
    renderScreen(React.createElement(MoviesPage), { path: '/movies' });
    await waitFor(() => expect(document.querySelector('img[src*="matrix.jpg"]')).toBeTruthy());
    expect(screen.getByTestId('catalog-rows')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Películas' })).toBeTruthy();
    expect(screen.getByLabelText('Película The Matrix (1999)')).toBeTruthy();
    expect(mockApi.catalog.list).not.toHaveBeenCalled();
  });

  it('offers the Spanish toolbar with facets and the pending TMDB note', async () => {
    renderScreen(React.createElement(MoviesPage), { path: '/movies' });
    await waitFor(() => expect(screen.getByTestId('pending-tmdb-note')).toBeTruthy());
    expect(screen.getByTestId('pending-tmdb-note').textContent).toContain('12 títulos todavía sin datos de TMDB');
    expect(screen.getByRole('option', { name: 'Agregadas recientemente' })).toBeTruthy();
    expect(screen.getByRole('option', { name: 'A–Z' })).toBeTruthy();
    expect(screen.getByRole('option', { name: 'Año' })).toBeTruthy();
    expect(screen.getByRole('option', { name: '2019' })).toBeTruthy();
    expect(screen.getByRole('option', { name: '4K' })).toBeTruthy();
    expect(screen.getByRole('option', { name: 'Acción' })).toBeTruthy();
    expect(mockApi.catalog.facets).toHaveBeenCalledWith({ type: 'movie' });
  });

  it('searches in main after the debounce and returns to rows when cleared', async () => {
    renderScreen(React.createElement(MoviesPage), { path: '/movies' });
    await screen.findByTestId('catalog-rows');

    fireEvent.change(screen.getByLabelText('Buscar en Películas'), { target: { value: 'matrix' } });
    expect(mockApi.catalog.list).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.getByTestId('catalog-grid')).toBeTruthy(), { timeout: 2000 });
    expect(lastListInput()).toEqual({ type: 'movie', sort: 'name', search: 'matrix', limit: 60, offset: 0 });
    expect(screen.getByTestId('location').textContent).toBe('/movies?q=matrix');

    fireEvent.click(screen.getByRole('button', { name: 'Limpiar' }));
    await waitFor(() => expect(screen.getByTestId('catalog-rows')).toBeTruthy());
    expect((screen.getByLabelText('Buscar en Películas') as HTMLInputElement).value).toBe('');
  });

  it('filters by year, quality and genre in main', async () => {
    renderScreen(React.createElement(MoviesPage), { path: '/movies' });
    await screen.findByRole('option', { name: '2019' });

    fireEvent.change(screen.getByLabelText('Año'), { target: { value: '2019' } });
    await waitFor(() => expect(lastListInput()).toMatchObject({ year: 2019 }));
    fireEvent.change(screen.getByLabelText('Calidad'), { target: { value: '4K' } });
    await waitFor(() => expect(lastListInput()).toMatchObject({ year: 2019, quality: '4K' }));
    fireEvent.change(screen.getByLabelText('Género'), { target: { value: '28' } });
    await waitFor(() => expect(lastListInput()).toMatchObject({ year: 2019, quality: '4K', genreId: 28 }));
    fireEvent.change(screen.getByLabelText('Ordenar'), { target: { value: 'recent' } });
    await waitFor(() => expect(lastListInput()).toMatchObject({ sort: 'recent', genreId: 28 }));
    expect(screen.getByText('1 resultado')).toBeTruthy();
  });

  it('opens a category from the list as a grid, with Volver back to rows', async () => {
    renderScreen(React.createElement(MoviesPage), { path: '/movies' });
    const list = await screen.findByTestId('category-list');
    await waitFor(() => expect(list.textContent).toContain('SERIES ANIME'));

    fireEvent.click(screen.getByRole('button', { name: 'Action' }));
    await waitFor(() => expect(screen.getByTestId('catalog-grid')).toBeTruthy());
    expect(lastListInput()).toMatchObject({ type: 'movie', groupTitle: 'Action', offset: 0, limit: 60 });
    expect(mockApi.catalog.facets).toHaveBeenLastCalledWith({ type: 'movie', groupTitle: 'Action' });

    fireEvent.click(screen.getByRole('button', { name: /Volver/ }));
    await waitFor(() => expect(screen.getByTestId('catalog-rows')).toBeTruthy());
  });

  it('keeps "Ver todo" working as the category grid', async () => {
    renderScreen(React.createElement(MoviesPage), { path: '/movies' });
    fireEvent.click(await screen.findByRole('button', { name: 'Ver todo (30)' }));
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/movies?group=Action'));
    await waitFor(() => expect(screen.getByTestId('catalog-grid')).toBeTruthy());
  });

  it('shows the no-category group as "Sin categoría" and opens it with groupTitle ""', async () => {
    mockApi.catalog.grouped.mockResolvedValue({
      data: { groups: [{ title: '', count: 30, items: [MATRIX] }] },
    });
    mockApi.catalog.groups.mockResolvedValue({ data: ['', 'Action'] });
    renderScreen(React.createElement(MoviesPage), { path: '/movies' });
    expect(await screen.findByLabelText('Sin categoría')).toBeTruthy();
    await waitFor(() =>
      expect(screen.getByTestId('category-list').textContent).toContain('Sin categoría'),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Ver todo (30)' }));
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/movies?group=__none'));
    await waitFor(() => expect(screen.getByTestId('catalog-grid')).toBeTruthy());
    expect(lastListInput()).toMatchObject({ type: 'movie', groupTitle: '' });
    expect(mockApi.catalog.facets).toHaveBeenLastCalledWith({ type: 'movie', groupTitle: '' });
    expect(screen.getByRole('heading', { name: 'Sin categoría' })).toBeTruthy();
  });

  it('loads the next page of 60 with "Cargar más"', async () => {
    const page = (offset: number) =>
      Array.from({ length: 60 }, (_, index) => item({ id: offset + index + 1, name: `Peli ${offset + index + 1}` }));
    mockApi.catalog.list.mockImplementation(async (input: CatalogListInput) => ({
      data: { items: page(input.offset ?? 0).slice(0, input.offset ? 10 : 60), total: 70 },
    }));
    renderScreen(React.createElement(MoviesPage), { path: '/movies?q=peli' });
    fireEvent.click(await screen.findByRole('button', { name: 'Cargar más' }));
    await waitFor(() => expect(lastListInput()).toMatchObject({ offset: 60, limit: 60, search: 'peli' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Cargar más' })).toBeNull());
    expect(screen.getByText('70 resultados')).toBeTruthy();
  });

  it('says so when nothing matches', async () => {
    mockApi.catalog.list.mockResolvedValue({ data: { items: [], total: 0 } });
    renderScreen(React.createElement(MoviesPage), { path: '/movies?q=zzz' });
    expect(await screen.findByText(/No hay resultados/)).toBeTruthy();
  });
});

describe('SeriesPage', () => {
  it('shows only the chosen category in the grid and opens the series detail', async () => {
    const anime = item({ id: 3, name: 'Naruto', contentType: 'series', groupTitle: 'SERIES ANIME' });
    mockApi.catalog.list.mockResolvedValue({ data: { items: [anime], total: 1 } });
    renderScreen(React.createElement(SeriesPage), { path: '/series?group=SERIES%20ANIME' });
    await waitFor(() => expect(screen.getByLabelText('Serie Naruto')).toBeTruthy());
    expect(lastListInput()).toMatchObject({ type: 'series', groupTitle: 'SERIES ANIME' });
    expect(screen.getByRole('heading', { name: 'Series' })).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Serie Naruto'));
    expect(screen.getByTestId('location').textContent).toBe('/content/series/3');
  });
});
