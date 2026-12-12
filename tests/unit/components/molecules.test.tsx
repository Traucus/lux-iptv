/**
 * Molecule component tests — presentational compositions of atoms.
 * SSR-based assertions on the rendered markup.
 */
import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

// react-tv-space-navigation requires react-native; mock it before importing components that depend on it.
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
      {
        className,
        onClick: onSelect,
        role: 'button',
        tabIndex: 0,
        ...rest,
      },
      children,
    ),
  SpatialNavigationRoot: ({ children }: { children: React.ReactNode }) =>
    React.createElement(React.Fragment, null, children),
  SpatialNavigationNode: ({ children }: { children: React.ReactNode }) =>
    React.createElement(React.Fragment, null, children),
  SpatialNavigationView: ({ children }: { children: React.ReactNode }) =>
    React.createElement(React.Fragment, null, children),
  SpatialNavigationScrollView: ({ children }: { children: React.ReactNode }) =>
    React.createElement(React.Fragment, null, children),
}));

import { ChannelCard } from '../../../src/renderer/components/molecules/ChannelCard.tsx';
import { MoviePosterCard, PlaceholderArt } from '../../../src/renderer/components/molecules/MoviePosterCard.tsx';
import { SeriesPosterCard } from '../../../src/renderer/components/molecules/SeriesPosterCard.tsx';
import { EpisodeCard } from '../../../src/renderer/components/molecules/EpisodeCard.tsx';
import { HeroMetadata } from '../../../src/renderer/components/molecules/HeroMetadata.tsx';
import { CredentialFormTabs } from '../../../src/renderer/components/molecules/CredentialFormTabs.tsx';
import { ProgressOverlay } from '../../../src/renderer/components/molecules/ProgressOverlay.tsx';
import { SidebarNavItem } from '../../../src/renderer/components/molecules/SidebarNavItem.tsx';
import { SeasonTab } from '../../../src/renderer/components/molecules/SeasonTab.tsx';

function render(element: React.ReactElement): string {
  return renderToStaticMarkup(element);
}

describe('molecules', () => {
  describe('ChannelCard', () => {
    it('renders channel name and the Spanish live badge', () => {
      const html = render(
        <ChannelCard
          channel={{ id: 1, name: 'HBO', groupTitle: 'Premium', logo: null, currentProgram: null }}
        />,
      );
      expect(html).toContain('HBO');
      expect(html).toContain('EN VIVO');
      expect(html).not.toContain('>LIVE<');
    });

    it('renders current program when provided', () => {
      const html = render(
        <ChannelCard
          channel={{ id: 1, name: 'CNN', groupTitle: 'News', logo: null, currentProgram: 'Breaking News' }}
        />,
      );
      expect(html).toContain('Breaking News');
    });
  });

  describe('MoviePosterCard', () => {
    it('renders poster from URL', () => {
      const html = render(
        <MoviePosterCard
          movie={{ id: 1, name: 'Inception', year: 2010, posterPath: 'http://x/p.jpg', enriched: true }}
        />,
      );
      expect(html).toContain('Inception');
      expect(html).toContain('2010');
      expect(html).toContain('http://x/p.jpg');
    });

    it('shows placeholder letter when no poster', () => {
      const html = render(
        <MoviePosterCard
          movie={{ id: 2, name: 'Avatar', year: 2009, posterPath: null, enriched: false }}
        />,
      );
      expect(html).toContain('A');
    });
  });

  describe('SeriesPosterCard', () => {
    it('renders series title and season count', () => {
      const html = render(
        <SeriesPosterCard
          series={{ id: 1, name: 'Breaking Bad', year: 2008, posterPath: null, seasonCount: 5, enriched: true }}
        />,
      );
      expect(html).toContain('Breaking Bad');
      expect(html).toContain('5 temporadas');
    });

    it('handles singular season label', () => {
      const html = render(
        <SeriesPosterCard
          series={{ id: 1, name: 'Chernobyl', year: 2019, posterPath: null, seasonCount: 1, enriched: true }}
        />,
      );
      expect(html).toContain('1 temporada<');
    });
  });

  describe('EpisodeCard', () => {
    const base = { id: 1, season: 1, episode: 3, title: 'Pilot', thumbnailUrl: null, progress: 0 };

    it('renders "N. title" on a 16:9 card without progress or mark', () => {
      const html = render(<EpisodeCard episode={base} />);
      expect(html).toContain('3. Pilot');
      expect(html).toContain('aspect-video');
      expect(html).toContain('aria-label="Episodio 3: Pilot"');
      expect(html).not.toContain('episode-progress');
      expect(html).not.toContain('episode-watched');
    });

    it('renders the progress bar of a half-watched episode, without the mark', () => {
      const html = render(<EpisodeCard episode={{ ...base, progress: 0.4 }} />);
      expect(html).toContain('width:40%');
      expect(html).not.toContain('episode-watched');
    });

    it('renders an action next to the card, outside its selectable part', () => {
      const html = render(<EpisodeCard episode={base} action={<button type="button">ok</button>} />);
      expect(html).toContain('data-testid="episode-card"');
      expect(html).toContain('pr-10');
      expect(html.indexOf('<button type="button">ok</button>')).toBeGreaterThan(html.indexOf('3. Pilot'));
      expect(render(<EpisodeCard episode={base} />)).not.toContain('episode-card');
    });

    it('renders the watched mark from 90 %', () => {
      expect(render(<EpisodeCard episode={{ ...base, progress: 0.89 }} />)).not.toContain('episode-watched');
      const html = render(<EpisodeCard episode={{ ...base, progress: 0.9 }} />);
      expect(html).toContain('episode-watched');
      expect(html).toContain('title="Visto"');
    });

    it('renders the thumbnail when there is one', () => {
      const html = render(<EpisodeCard episode={{ ...base, thumbnailUrl: 'http://x/e.jpg' }} />);
      expect(html).toContain('src="http://x/e.jpg"');
    });
  });

  describe('HeroMetadata', () => {
    it('renders title, year, genres, synopsis', () => {
      const html = render(
        <HeroMetadata
          data={{
            title: 'Inception',
            year: 2010,
            genres: ['Action', 'Sci-Fi'],
            synopsis: 'A thief who steals corporate secrets.',
            rating: 8.8,
          }}
          onPlay={() => undefined}
          onMoreInfo={() => undefined}
        />,
      );
      expect(html).toContain('Inception');
      expect(html).toContain('2010');
      expect(html).toContain('Action, Sci-Fi');
      expect(html).toContain('8.8');
      expect(html).toContain('A thief');
      expect(html).toContain('Reproducir');
      expect(html).toContain('Más información');
    });

    it('hides year/rating when missing', () => {
      const html = render(
        <HeroMetadata
          data={{ title: 'X', year: null, genres: [], synopsis: null, rating: null }}
        />,
      );
      expect(html).toContain('X');
      expect(html).not.toContain('★');
    });
  });

  describe('CredentialFormTabs', () => {
    it('marks active tab', () => {
      const html = render(
        <CredentialFormTabs active="xtream" onChange={() => undefined} />,
      );
      expect(html).toContain('aria-selected="true"');
      expect(html).toContain('Xtream Codes API');
      expect(html).toContain('Lista M3U (URL)');
      expect(html).toContain('bg-primary-500');
    });

    it('renders both tabs', () => {
      const html = render(
        <CredentialFormTabs active="m3u" onChange={() => undefined} />,
      );
      expect(html).toContain('id="tab-xtream"');
      expect(html).toContain('id="tab-m3u"');
    });
  });

  describe('ProgressOverlay', () => {
    it('renders phase and counts during ingest', () => {
      const html = render(
        <ProgressOverlay
          phase="PERSIST"
          percent={42}
          counts={{ live: 100, movies: 250, series: 30, radio: 0, total: 380 }}
          onCancel={() => undefined}
        />,
      );
      expect(html).toContain('Procesando la lista IPTV');
      expect(html).toContain('role="progressbar"');
      expect(html).toContain('100');
      expect(html).toContain('250');
      expect(html).toContain('30');
      expect(html).toContain('Películas');
      expect(html).toContain('Cancelar');
    });

    it('renders DONE message with no cancel button', () => {
      const html = render(
        <ProgressOverlay
          phase="DONE"
          percent={100}
          counts={{ live: 0, movies: 0, series: 0, radio: 0, total: 0 }}
        />,
      );
      expect(html).toContain('¡Lista cargada!');
      expect(html).not.toContain('Cancelar');
    });

    it('renders error state with Retry button', () => {
      const html = render(
        <ProgressOverlay
          phase="ERROR"
          percent={10}
          counts={{ live: 0, movies: 0, series: 0, radio: 0, total: 0 }}
          errorMessage="Network unreachable"
          onRetry={() => undefined}
          onCancel={() => undefined}
        />,
      );
      expect(html).toContain('Error al cargar la lista');
      expect(html).toContain('Network unreachable');
      expect(html).toContain('Reintentar');
      expect(html).toContain('Cerrar');
      expect(html).not.toContain('¡Lista cargada!');
    });

    it('renders cancelled copy and never calls it complete', () => {
      const html = render(
        <ProgressOverlay
          phase="CANCELLED"
          percent={15}
          counts={{ live: 1, movies: 0, series: 0, radio: 0, total: 1 }}
          onCancel={() => undefined}
        />,
      );
      expect(html).toContain('Carga cancelada');
      expect(html).not.toContain('¡Lista cargada!');
      expect(html).toContain('Cerrar');
      expect(html).not.toContain('>Cancelar</button>');
    });
  });

  describe('SidebarNavItem', () => {
    it('renders label when expanded', () => {
      const html = render(
        <SidebarNavItem
          icon={<span>H</span>}
          label="Home"
          expanded
          active
        />,
      );
      expect(html).toContain('Home');
      expect(html).toContain('data-active');
      expect(html).toContain('bg-primary-500/15');
    });

    it('hides label when collapsed', () => {
      const html = render(
        <SidebarNavItem icon={<span>H</span>} label="Home" expanded={false} />,
      );
      expect(html).not.toContain('>Home<');
    });
  });

  describe('SeasonTab', () => {
    it('marks active tab', () => {
      const html = render(<SeasonTab seasonNumber={2} active episodeCount={10} />);
      expect(html).toContain('aria-selected="true"');
      expect(html).toContain('Temporada 2');
      expect(html).toContain('(10)');
      expect(html).toContain('bg-primary-500');
    });

    it('renders inactive tab', () => {
      const html = render(<SeasonTab seasonNumber={1} />);
      expect(html).toContain('aria-selected="false"');
    });
  });

  describe('PlaceholderArt', () => {
    it('shows first letter capitalized', () => {
      const html = render(<PlaceholderArt label="avengers" />);
      expect(html).toContain('A');
    });

    it('falls back to ? for empty label', () => {
      const html = render(<PlaceholderArt label="" />);
      expect(html).toContain('?');
    });
  });
});
