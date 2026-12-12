// @vitest-environment happy-dom
/**
 * En vivo: entries of one channel that differ only by a quality tag or an
 * op2/op3 suffix become one card listing the qualities. The card plays the
 * best (4K > FHD > HD > HQ > SD > LQ); a quality button plays that entry;
 * unmatched names stay single cards. The heart toggles the favorite.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import React from 'react';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';

vi.mock('react-tv-space-navigation', async () => (await import('./render-screen')).spatialNavigationMock);
vi.mock('../../../src/renderer/lib/api', async () => {
  const { mockApi } = await import('./mock-lux-api');
  return { createLuxAPI: () => mockApi };
});

import { LivePage } from '../../../src/renderer/features/live/LivePage';
import { groupChannels } from '../../../src/renderer/features/live/channel-groups';
import { item, mockApi, resetMockApi } from './mock-lux-api';
import { renderScreen } from './render-screen';
import type { CatalogListInput } from '../../../src/shared/types/ipc';

const live = (id: number, name: string, groupTitle = 'ARGENTINA') =>
  item({ id, name, groupTitle, contentType: 'live' });

const AMERICA = [
  live(11, 'AR | AMERICA TV *HD'),
  live(10, 'AR | AMERICA TV *FHD'),
  live(12, 'AR | AMERICA TV *HQ'),
  live(13, 'AR | AMERICA TV *LQ'),
];

describe('groupChannels', () => {
  it('groups the four qualities of one channel and picks FHD as best', () => {
    const [group, ...rest] = groupChannels(AMERICA);
    expect(rest).toHaveLength(0);
    expect(group?.name).toBe('AR | AMERICA TV');
    expect(group?.best.id).toBe(10);
    expect(group?.entries.map((entry) => entry.label)).toEqual(['FHD', 'HD', 'HQ', 'LQ']);
  });

  it('keeps unmatched names as single cards with their own name', () => {
    const groups = groupChannels([live(1, 'TELEFE'), live(2, 'CANAL 9 HD')]);
    expect(groups.map((group) => group.name)).toEqual(['TELEFE', 'CANAL 9 HD']);
    expect(groups.every((group) => group.entries.length === 1)).toBe(true);
  });

  it('groups op2/op3 suffixes and numbers repeated qualities', () => {
    const [group] = groupChannels([live(1, 'ESPN *HD'), live(2, 'ESPN *HD op2'), live(3, 'ESPN *4K')]);
    expect(group?.best.id).toBe(3);
    expect(group?.entries.map((entry) => entry.label)).toEqual(['4K', 'HD', 'HD 2']);
  });

  it('never groups across categories', () => {
    const groups = groupChannels([live(1, 'ESPN *HD', 'A'), live(2, 'ESPN *FHD', 'B')]);
    expect(groups).toHaveLength(2);
  });

  it('prefers the quality computed by main when present', () => {
    const [group] = groupChannels([
      { ...live(1, 'FOX *HD'), quality: 'SD' },
      { ...live(2, 'FOX *LQ'), quality: 'LQ' },
    ]);
    expect(group?.entries.map((entry) => entry.label)).toEqual(['SD', 'LQ']);
  });
});

beforeEach(() => {
  vi.clearAllMocks();
  resetMockApi();
  mockApi.catalog.grouped.mockResolvedValue({
    data: { groups: [{ title: 'ARGENTINA', count: 5, items: [...AMERICA, live(20, 'TELEFE')] }] },
  });
});

describe('LivePage', () => {
  it('shows one card for the grouped channel and plays the best entry', async () => {
    renderScreen(React.createElement(LivePage), { path: '/live' });
    const card = await screen.findByLabelText('Canal AR | AMERICA TV');
    expect(screen.getByLabelText('Canal TELEFE')).toBeTruthy();
    expect(screen.queryByLabelText('Canal AR | AMERICA TV *HD')).toBeNull();
    for (const quality of ['FHD', 'HD', 'HQ', 'LQ']) {
      expect(within(card).getByRole('button', { name: `Ver AR | AMERICA TV en ${quality}` })).toBeTruthy();
    }
    expect(screen.getAllByText('EN VIVO').length).toBe(2);

    fireEvent.click(card);
    expect(screen.getByTestId('location').textContent).toBe('/watch/live/10');
  });

  it('hides "Ver todo" when the whole category is already shown as grouped cards', async () => {
    renderScreen(React.createElement(LivePage), { path: '/live' });
    await screen.findByLabelText('Canal AR | AMERICA TV');
    expect(screen.queryByRole('button', { name: /Ver todo/ })).toBeNull();
  });

  it('shows "Ver todo" without the raw entry count when the category has more', async () => {
    mockApi.catalog.grouped.mockResolvedValue({
      data: { groups: [{ title: 'ARGENTINA', count: 80, items: AMERICA }] },
    });
    renderScreen(React.createElement(LivePage), { path: '/live' });
    expect(await screen.findByRole('button', { name: 'Ver todo' })).toBeTruthy();
  });

  it('plays the chosen quality without opening the best one', async () => {
    renderScreen(React.createElement(LivePage), { path: '/live' });
    fireEvent.click(await screen.findByRole('button', { name: 'Ver AR | AMERICA TV en LQ' }));
    expect(screen.getByTestId('location').textContent).toBe('/watch/live/13');
  });

  it('toggles the channel favorite from the heart without playing', async () => {
    renderScreen(React.createElement(LivePage), { path: '/live' });
    fireEvent.click(await screen.findByRole('button', { name: 'Agregar TELEFE a favoritos' }));
    expect(screen.getByTestId('location').textContent).toBe('/live');
    await waitFor(() =>
      expect(mockApi.favorites.toggle).toHaveBeenCalledWith({ contentType: 'live', name: 'TELEFE' }),
    );
  });

  it('lights the heart of a favorite channel', async () => {
    mockApi.favorites.list.mockResolvedValue({
      data: { items: [{ contentType: 'live', name: 'AR | AMERICA TV *HD', addedAt: 1, item: AMERICA[0] }] },
    });
    renderScreen(React.createElement(LivePage), { path: '/live' });
    expect(await screen.findByRole('button', { name: 'Quitar AR | AMERICA TV de favoritos' })).toBeTruthy();
  });

  it('groups channels in the search grid too, without a genre filter', async () => {
    mockApi.catalog.list.mockResolvedValue({ data: { items: AMERICA, total: 4 } });
    renderScreen(React.createElement(LivePage), { path: '/live?q=america' });
    await screen.findByTestId('catalog-grid');
    expect(screen.getAllByLabelText('Canal AR | AMERICA TV')).toHaveLength(1);
    const calls = mockApi.catalog.list.mock.calls;
    expect(calls[calls.length - 1]?.[0] as CatalogListInput).toMatchObject({ type: 'live', search: 'america' });
    expect(screen.queryByLabelText('Género')).toBeNull();
    expect(screen.getByRole('heading', { name: 'En vivo' })).toBeTruthy();
  });
});
