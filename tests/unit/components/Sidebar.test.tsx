// @vitest-environment happy-dom
/**
 * Sidebar tests — Spanish entries in the order the spec fixes, Favoritos is a
 * real section now (it has a route and IPC), Search stays hidden until it has
 * a screen (REQ-NAV-DEAD-BUTTONS), and Series no longer uses a star icon.
 */
import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { render, screen } from '@testing-library/react';

vi.mock('react-tv-space-navigation', () => ({
  SpatialNavigationFocusableView: ({ children, onSelect, ...rest }: { children: React.ReactNode; onSelect?: () => void }) =>
    React.createElement('div', { ...rest, onClick: onSelect }, children),
  SpatialNavigationRoot: ({ children }: { children: React.ReactNode }) =>
    React.createElement(React.Fragment, null, children),
  SpatialNavigationNode: ({ children }: { children: React.ReactNode }) =>
    React.createElement(React.Fragment, null, children),
  SpatialNavigationView: ({ children }: { children: React.ReactNode }) =>
    React.createElement(React.Fragment, null, children),
}));

import { Sidebar } from '../../../src/renderer/components/organisms/Sidebar.tsx';
import { pathForSection, sectionForPath } from '../../../src/renderer/features/shell/navigation';

const LABELS = ['Inicio', 'En vivo', 'Películas', 'Series', 'Favoritos', 'Guía', 'Ajustes'];

describe('Sidebar — navigation entries', () => {
  it('renders the Spanish entries in order', () => {
    const { container } = render(<Sidebar active="home" />);
    const labels = Array.from(container.querySelectorAll('[aria-label]'))
      .map((node) => node.getAttribute('aria-label'))
      .filter((label): label is string => LABELS.includes(label ?? ''));
    expect(labels).toEqual(LABELS);
  });

  it('keeps no English labels', () => {
    render(<Sidebar active="home" />);
    for (const label of ['Home', 'Live TV', 'Movies', 'TV Guide', 'Settings', 'Favorites']) {
      expect(screen.queryByLabelText(label)).toBeNull();
    }
  });

  it('renders Favoritos (real section) and still hides Search', () => {
    render(<Sidebar active="home" />);
    expect(screen.getByLabelText('Favoritos')).toBeTruthy();
    expect(screen.queryByLabelText('Search')).toBeNull();
    expect(screen.queryByLabelText('Buscar')).toBeNull();
  });

  it('uses a non-star icon for Series and a heart for Favoritos', () => {
    render(<Sidebar active="home" />);
    const series = screen.getByLabelText('Series');
    expect(series.querySelector('[data-icon="series"]')).toBeTruthy();
    expect(series.querySelector('polygon')).toBeNull();
    expect(screen.getByLabelText('Favoritos').querySelector('[data-icon="favorites"]')).toBeTruthy();
  });

  it('marks the active entry with data-active', () => {
    const { container } = render(<Sidebar active="movies" />);
    const items = container.querySelectorAll('[data-active]');
    expect(items).toHaveLength(1);
    expect(screen.getByLabelText('Películas').querySelector('[data-active]')).toBeTruthy();
  });

  it('marks nothing when no section is active', () => {
    const { container } = render(<Sidebar active={null} />);
    expect(container.querySelectorAll('[data-active]')).toHaveLength(0);
  });

  it('calls onSelect with the chosen section key', () => {
    const onSelect = vi.fn();
    render(<Sidebar active="home" onSelect={onSelect} />);
    screen.getByLabelText('En vivo').click();
    expect(onSelect).toHaveBeenCalledWith('live');
    screen.getByLabelText('Favoritos').click();
    expect(onSelect).toHaveBeenCalledWith('favorites');
    screen.getByLabelText('Ajustes').click();
    expect(onSelect).toHaveBeenCalledWith('settings');
  });
});

describe('shell navigation map', () => {
  it('maps sections to routes', () => {
    expect(pathForSection('favorites')).toBe('/favorites');
    expect(pathForSection('settings')).toBe('/ingest');
    expect(pathForSection('home')).toBe('/');
  });

  it('lights the section of a route, including detail pages', () => {
    expect(sectionForPath('/')).toBe('home');
    expect(sectionForPath('/movies')).toBe('movies');
    expect(sectionForPath('/content/movie/3')).toBe('movies');
    expect(sectionForPath('/content/series/3')).toBe('series');
    expect(sectionForPath('/live')).toBe('live');
    expect(sectionForPath('/favorites')).toBe('favorites');
    expect(sectionForPath('/epg')).toBe('epg');
    expect(sectionForPath('/ingest')).toBe('settings');
    expect(sectionForPath('/elsewhere')).toBeNull();
  });
});
