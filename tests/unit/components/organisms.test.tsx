/**
 * Organism component tests (static markup). The rotating banner and the
 * horizontal row need a DOM and timers: see `rows-and-banner.test.tsx`.
 */
import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// Mock react-tv-space-navigation before any imports that depend on it.
vi.mock('react-tv-space-navigation', () => ({
  SpatialNavigationFocusableView: ({
    children,
    className,
    onSelect,
    ...rest
  }: {
    children: React.ReactNode;
    className?: string;
    onSelect?: () => void;
    'aria-label'?: string;
  }) =>
    React.createElement(
      'div',
      { className, onClick: onSelect, role: 'button', tabIndex: 0, ...rest },
      children,
    ),
  SpatialNavigationRoot: ({ children }: { children: React.ReactNode }) =>
    React.createElement(React.Fragment, null, children),
  SpatialNavigationNode: ({ children }: { children: React.ReactNode }) =>
    React.createElement(React.Fragment, null, children),
  SpatialNavigationView: ({ children }: { children: React.ReactNode }) =>
    React.createElement(React.Fragment, null, children),
}));

import { HeroBanner } from '../../../src/renderer/components/organisms/HeroBanner.tsx';
import { DetailHeader } from '../../../src/renderer/components/organisms/DetailHeader.tsx';
import { EpisodeGrid } from '../../../src/renderer/components/organisms/EpisodeGrid.tsx';

function render(element: React.ReactElement): string {
  return renderToStaticMarkup(element);
}

describe('organisms', () => {
  describe('HeroBanner', () => {
    it('renders backdrop image when provided', () => {
      const html = render(
        <HeroBanner
          data={{ title: 'Inception', year: 2010, genres: ['Action'], synopsis: 'A thief', rating: 8.8 }}
          backdropUrl="http://example.com/bg.jpg"
          onPlay={() => undefined}
          onMoreInfo={() => undefined}
        />,
      );
      expect(html).toContain('http://example.com/bg.jpg');
      expect(html).toContain('Inception');
      expect(html).toContain('Reproducir');
      expect(html).toContain('Más información');
    });

    it('renders gradient fallback when no backdrop', () => {
      const html = render(
        <HeroBanner
          data={{ title: 'X', year: null, genres: [], synopsis: null, rating: null }}
        />,
      );
      expect(html).toContain('bg-gradient-to-br');
      expect(html).not.toContain('<img');
    });
  });

  describe('DetailHeader', () => {
    it('renders title, meta, genres and no notice when there is TMDB data', () => {
      const html = render(
        <DetailHeader
          title="The Matrix"
          meta={['1999', '2 h 16 min', '★ 8.2']}
          genres={['Acción', 'Ciencia ficción']}
        />,
      );
      expect(html).toContain('The Matrix');
      expect(html).toContain('1999 · 2 h 16 min · ★ 8.2');
      expect(html).toContain('Acción');
      expect(html).toContain('Ciencia ficción');
      expect(html).not.toContain('TMDB');
    });

    it('shows the single notice it receives', () => {
      const html = render(
        <DetailHeader title="Raw Title" notice="Sin datos de TMDB para este título" />,
      );
      expect(html.match(/Sin datos de TMDB para este título/g)).toHaveLength(1);
    });

    it('renders backdrop and poster images when provided', () => {
      const html = render(
        <DetailHeader
          title="Movie"
          backdropUrl="http://example.com/b.jpg"
          posterUrl="http://example.com/p.jpg"
        />,
      );
      expect(html).toContain('http://example.com/b.jpg');
      expect(html).toContain('http://example.com/p.jpg');
      expect(html).toContain('object-cover');
    });
  });

  describe('EpisodeGrid', () => {
    it('renders empty state when no episodes', () => {
      const html = render(<EpisodeGrid episodes={[]} />);
      expect(html).toContain('No hay episodios disponibles');
    });

    it('renders episodes in grid', () => {
      const html = render(
        <EpisodeGrid
          episodes={[
            { id: 1, season: 1, episode: 1, name: 'Pilot', thumbnailUrl: null, durationSec: 1800, watched: false },
            { id: 2, season: 1, episode: 2, name: 'Ep2', thumbnailUrl: null, durationSec: 1800, watched: true },
          ]}
        />,
      );
      expect(html).toContain('Ep. 1 — Pilot');
      expect(html).toContain('Ep. 2 — Ep2');
      expect(html).toContain('grid grid-cols-1');
    });
  });
});
