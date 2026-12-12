// @vitest-environment happy-dom
/**
 * ChannelCard — grouped qualities and favorite heart. Nested buttons must not
 * trigger the card's own select (which plays the best entry).
 */
import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';

vi.mock('react-tv-space-navigation', async () => (await import('../features/render-screen')).spatialNavigationMock);

import { ChannelCard } from '../../../src/renderer/components/molecules/ChannelCard';
import { SeriesPosterCard } from '../../../src/renderer/components/molecules/SeriesPosterCard';

describe('SeriesPosterCard', () => {
  it('omits the season count when the list does not know it', () => {
    render(
      React.createElement(SeriesPosterCard, {
        series: { id: 1, name: 'Dark', year: 2017, posterPath: null, enriched: true },
      }),
    );
    expect(screen.getByText('2017')).toBeTruthy();
    expect(screen.queryByText(/temporada/)).toBeNull();
    expect(screen.getByLabelText('Serie Dark (2017)')).toBeTruthy();
  });
});

const grouped = {
  id: 1,
  name: 'AR | AMERICA TV',
  groupTitle: 'AR',
  logo: null,
  qualities: [
    { id: 1, label: 'FHD' },
    { id: 2, label: 'HD' },
  ],
};

describe('ChannelCard', () => {
  it('lists quality buttons only for a grouped channel', () => {
    render(React.createElement(ChannelCard, { channel: grouped }));
    expect(screen.getByRole('button', { name: 'Ver AR | AMERICA TV en FHD' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Ver AR | AMERICA TV en HD' })).toBeTruthy();
  });

  it('hides the quality list for a single entry', () => {
    render(
      React.createElement(ChannelCard, {
        channel: { id: 1, name: 'CNN', groupTitle: null, logo: null, qualities: [{ id: 1, label: 'HD' }] },
      }),
    );
    expect(screen.queryByRole('button', { name: 'Ver CNN en HD' })).toBeNull();
  });

  it('plays a quality without selecting the card', () => {
    const onSelect = vi.fn();
    const onSelectQuality = vi.fn();
    render(React.createElement(ChannelCard, { channel: grouped, onSelect, onSelectQuality }));
    fireEvent.click(screen.getByRole('button', { name: 'Ver AR | AMERICA TV en HD' }));
    expect(onSelectQuality).toHaveBeenCalledWith({ id: 2, label: 'HD' });
    expect(onSelect).not.toHaveBeenCalled();
    fireEvent.click(screen.getByLabelText('Canal AR | AMERICA TV'));
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it('toggles the favorite without selecting the card', () => {
    const onSelect = vi.fn();
    const onToggleFavorite = vi.fn();
    const channel = { id: 1, name: 'CNN', groupTitle: null, logo: null };
    const { rerender } = render(React.createElement(ChannelCard, { channel, onSelect, onToggleFavorite }));
    fireEvent.click(screen.getByRole('button', { name: 'Agregar CNN a favoritos' }));
    expect(onToggleFavorite).toHaveBeenCalled();
    expect(onSelect).not.toHaveBeenCalled();
    rerender(React.createElement(ChannelCard, { channel, onSelect, onToggleFavorite, favorite: true }));
    expect(screen.getByRole('button', { name: 'Quitar CNN de favoritos' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('has no heart when it cannot toggle', () => {
    render(React.createElement(ChannelCard, { channel: { id: 1, name: 'CNN', groupTitle: null, logo: null } }));
    expect(screen.queryByRole('button', { name: /favoritos/ })).toBeNull();
  });
});
