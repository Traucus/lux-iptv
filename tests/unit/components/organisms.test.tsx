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
import { DetailBackdrop } from '../../../src/renderer/components/organisms/DetailBackdrop.tsx';
import { EpisodeRow } from '../../../src/renderer/components/organisms/EpisodeRow.tsx';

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

    it('renders the poster and keeps the veil on the text block only', () => {
      const html = render(<DetailHeader title="Movie" posterUrl="http://example.com/p.jpg" />);
      expect(html).toContain('http://example.com/p.jpg');
      expect(html).toMatch(/class="[^"]*bg-black\/55[^"]*" data-testid="detail-header-veil"/);
      expect(html.match(/bg-black\/55/g)).toHaveLength(1);
      // The backdrop belongs to the page frame (DetailBackdrop), not to the header.
      expect(html).not.toContain('data-role="backdrop"');
    });
  });

  describe('DetailBackdrop', () => {
    it('renders a sticky full-height backdrop that fades to dark, behind the content', () => {
      const html = render(
        <DetailBackdrop backdropUrl="http://example.com/b.jpg">
          <p>contenido</p>
        </DetailBackdrop>,
      );
      expect(html).toContain('src="http://example.com/b.jpg"');
      expect(html).toContain('data-role="backdrop"');
      expect(html).toMatch(/class="sticky -top-6 h-screen[^"]*-mb-\[100vh\]/);
      expect(html).toContain('to-surface');
      expect(html).toContain('contenido');
    });

    it('cancels the p-6 of the scrolling <main> on the frame and on the sticky offset', () => {
      // AppShell's <main> has p-6, and a sticky offset is measured from the
      // scroll container's content box: -top-6 pins the layer at the very
      // top of the scrollport; top-0 would leave a 1.5rem band.
      const html = render(
        <DetailBackdrop backdropUrl="http://example.com/b.jpg">
          <p>contenido</p>
        </DetailBackdrop>,
      );
      expect(html).toMatch(/class="relative -m-6 min-h-screen[^"]*" data-testid="detail-frame"/);
      const layer = /class="([^"]*)"[^>]*data-testid="detail-backdrop"/.exec(html)?.[1].split(' ') ?? [];
      expect(layer).toEqual(expect.arrayContaining(['sticky', '-top-6', 'h-screen', '-mb-[100vh]', 'transform-gpu']));
      expect(layer).not.toContain('top-0');
      expect(layer).not.toContain('fixed');
    });

    it('falls back to a dark gradient without an image', () => {
      const html = render(
        <DetailBackdrop backdropUrl={null}>
          <p>contenido</p>
        </DetailBackdrop>,
      );
      expect(html).not.toContain('data-role="backdrop"');
      expect(html).toContain('data-role="backdrop-fallback"');
    });
  });

  describe('EpisodeRow', () => {
    it('renders empty state when no episodes', () => {
      const html = render(<EpisodeRow episodes={[]} />);
      expect(html).toContain('No hay episodios disponibles');
    });

    it('renders the episodes as cards in the arrow row', () => {
      const html = render(
        <EpisodeRow
          episodes={[
            { id: 1, season: 1, episode: 1, title: 'Pilot', thumbnailUrl: null, progress: 0 },
            { id: 2, season: 1, episode: 2, title: 'Ep2', thumbnailUrl: null, progress: 0.95 },
          ]}
        />,
      );
      expect(html).toContain('1. Pilot');
      expect(html).toContain('2. Ep2');
      expect(html).toContain('data-testid="category-row-track"');
      expect(html).toContain('aspect-video');
      expect(html.match(/data-testid="episode-watched"/g)).toHaveLength(1);
    });
  });
});
