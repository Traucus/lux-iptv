// @vitest-environment happy-dom
/**
 * Favoritos: rows Canales / Películas / Series from favorites:list. A favorite
 * whose title left the provider list stays visible, disabled, with a note.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import React from 'react';
import { fireEvent, screen, within } from '@testing-library/react';

vi.mock('react-tv-space-navigation', async () => (await import('./render-screen')).spatialNavigationMock);
vi.mock('../../../src/renderer/lib/api', async () => {
  const { mockApi } = await import('./mock-lux-api');
  return { createLuxAPI: () => mockApi };
});

import { FavoritesPage } from '../../../src/renderer/features/favorites/FavoritesPage';
import { item, mockApi, resetMockApi } from './mock-lux-api';
import { renderScreen } from './render-screen';

beforeEach(() => {
  vi.clearAllMocks();
  resetMockApi();
});

describe('FavoritesPage', () => {
  it('explains how to add favorites when there are none', async () => {
    renderScreen(React.createElement(FavoritesPage), { path: '/favorites' });
    expect(await screen.findByTestId('favorites-empty')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Favoritos' })).toBeTruthy();
  });

  it('groups favorites by type and opens the current entry', async () => {
    mockApi.favorites.list.mockResolvedValue({
      data: {
        items: [
          { contentType: 'live', name: 'TELEFE', addedAt: 3, item: item({ id: 5, name: 'TELEFE', contentType: 'live' }) },
          { contentType: 'movie', name: 'Ad Astra (2019) 4K', addedAt: 2, item: item({ id: 88, name: 'Ad Astra (2019) 4K' }) },
          { contentType: 'series', name: 'Dark', addedAt: 1, item: item({ id: 4, name: 'Dark', contentType: 'series' }) },
        ],
      },
    });
    renderScreen(React.createElement(FavoritesPage), { path: '/favorites' });

    const channels = await screen.findByLabelText('Canales');
    expect(within(channels).getByLabelText('Canal TELEFE')).toBeTruthy();
    expect(within(screen.getByLabelText('Series')).getByLabelText('Serie Dark')).toBeTruthy();

    // The favorite kept its name; the refresh gave the movie a new id (88).
    fireEvent.click(within(screen.getByLabelText('Películas')).getByLabelText('Película Ad Astra (2019) 4K'));
    expect(screen.getByTestId('location').textContent).toBe('/content/movie/88');
  });

  it('shows an unavailable favorite disabled with a note', async () => {
    mockApi.favorites.list.mockResolvedValue({
      data: { items: [{ contentType: 'movie', name: 'Borrada', addedAt: 1, item: null }] },
    });
    renderScreen(React.createElement(FavoritesPage), { path: '/favorites' });
    const card = await screen.findByLabelText('Borrada (no disponible)');
    expect(card.getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByText('No disponible en la lista actual')).toBeTruthy();
    expect(screen.getByText('Sin canales favoritos.')).toBeTruthy();
  });
});
