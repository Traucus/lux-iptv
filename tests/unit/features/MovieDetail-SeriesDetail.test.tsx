// @vitest-environment happy-dom
/**
 * MovieDetail + SeriesDetail — direct component tests:
 *  - synopsis, genres, runtime and rating come from TMDB details (main);
 *  - the backdrop flows to DetailHeader, with provider art as fallback;
 *  - one notice when there is no TMDB data, a different one while pending;
 *  - the series episode number is taken from the Episode DTO;
 *  - the Xtream plot and backdrop fill in for a series without TMDB data.
 */
import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { render, screen } from '@testing-library/react';

vi.mock('react-tv-space-navigation', async () => (await import('./render-screen')).spatialNavigationMock);
vi.mock('../../../src/renderer/lib/api', async () => {
  const { mockApi } = await import('./mock-lux-api');
  return { createLuxAPI: () => mockApi };
});

import { MovieDetail } from '../../../src/renderer/features/detail/MovieDetail.tsx';
import { SeriesDetailView } from '../../../src/renderer/features/detail/SeriesDetail.tsx';
import { formatRuntimeMinutes } from '../../../src/renderer/lib/catalog-view';
import type { CatalogItem, Episode, SeriesDetail, TmdbDetails } from '../../../src/shared/types/ipc';
import { tmdbDetails } from '../../fixtures/tmdb-details';

const movie: CatalogItem = {
  id: 1,
  name: 'The Matrix',
  url: 'http://x',
  groupTitle: 'Sci-Fi',
  cover: 'https://provider/cover.jpg',
  year: 1999,
  contentType: 'movie',
  mediaFormat: 'unknown',
  containerExtension: '',
  directSource: '',
  httpHeaders: {},
};

function details(overrides: Partial<TmdbDetails> = {}): TmdbDetails {
  return tmdbDetails({
    tmdbId: 603,
    title: 'Matrix',
    overview: 'A hacker discovers reality is a simulation.',
    posterUrl: 'https://image.tmdb.org/t/p/w500/p.jpg',
    backdropUrl: 'https://image.tmdb.org/t/p/original/b.jpg',
    genres: ['Acción', 'Ciencia ficción', 'Aventura'],
    runtime: 142,
    voteAverage: 8.7,
    year: 1999,
    ...overrides,
  });
}

function wrap(ui: React.ReactElement): ReturnType<typeof render> {
  return render(ui);
}

describe('MovieDetail', () => {
  it('renders the synopsis, genres, runtime and rating from TMDB', () => {
    wrap(<MovieDetail item={movie} details={details()} />);
    expect(screen.getByTestId('movie-synopsis').textContent).toContain('hacker discovers reality');
    expect(screen.getByText('Acción')).toBeTruthy();
    expect(screen.getByText('Aventura')).toBeTruthy();
    expect(screen.getByTestId('detail-meta').textContent).toBe('1999 · 2 h 22 min · ★ 8.7');
  });

  it('omits runtime and rating when TMDB has none', () => {
    wrap(<MovieDetail item={movie} details={details({ runtime: null, voteAverage: null })} />);
    expect(screen.getByTestId('detail-meta').textContent).toBe('1999');
  });

  it('shows the backdrop main returns (TMDB original size) behind the page, unchanged', () => {
    wrap(<MovieDetail item={movie} details={details()} />);
    expect(document.querySelector('img[data-role="backdrop"]')?.getAttribute('src')).toBe(
      'https://image.tmdb.org/t/p/original/b.jpg',
    );
  });

  it('falls back to the provider cover without TMDB data and shows one notice', () => {
    wrap(<MovieDetail item={movie} details={null} />);
    expect(document.querySelector('img[data-role="poster"]')?.getAttribute('src')).toBe('https://provider/cover.jpg');
    expect(screen.getAllByText('Sin datos de TMDB para este título')).toHaveLength(1);
    expect(screen.queryByText('Sci-Fi')).toBeNull();
    expect(screen.queryByLabelText('Reparto y equipo')).toBeNull();
    expect(screen.queryByLabelText('Información')).toBeNull();
  });

  it('says it is still looking while main has the title pending', () => {
    wrap(<MovieDetail item={movie} details={details({ status: 'pending' })} />);
    expect(screen.getByText('Buscando datos en TMDB…')).toBeTruthy();
    expect(screen.queryByText('Sin datos de TMDB para este título')).toBeNull();
  });

  it('hides the trailer button without a trailer key', () => {
    wrap(<MovieDetail item={movie} details={details()} onOpenTrailer={() => undefined} />);
    expect(screen.queryByRole('button', { name: 'Tráiler' })).toBeNull();
  });
});

describe('SeriesDetailView', () => {
  const baseEpisode: Episode = {
    id: 1,
    seriesId: 1,
    name: 'Pilot',
    url: '',
    season: 1,
    episode: 1,
    cover: null,
    addedAt: 0,
  };

  function makeSeriesDetail(overrides: Partial<SeriesDetail> = {}): SeriesDetail {
    return {
      series: { ...movie, id: 1, name: 'Severance', cover: null, year: 2022, contentType: 'series' },
      seasons: [
        {
          seasonNumber: 1,
          episodes: [
            { ...baseEpisode, episode: 1, name: 'Good News About Hell' },
            { ...baseEpisode, id: 99, episode: 7, name: 'Defiant Jazz' },
          ],
        },
      ],
      ...overrides,
    };
  }

  it('renders the real episode number, not the SQLite primary key', () => {
    wrap(<SeriesDetailView series={makeSeriesDetail()} />);
    expect(screen.getByText('1. Good News About Hell')).toBeTruthy();
    expect(screen.queryByText('99. Defiant Jazz')).toBeNull();
    expect(screen.getByText('7. Defiant Jazz')).toBeTruthy();
  });

  it('renders the TMDB synopsis and backdrop when matched', () => {
    wrap(
      <SeriesDetailView
        series={makeSeriesDetail()}
        details={details({ overview: 'A procedure splits the memories.', backdropUrl: 'https://image.tmdb.org/t/p/w1280/sev.jpg' })}
      />,
    );
    expect(screen.getByTestId('series-synopsis').textContent).toContain('procedure splits the memories');
    expect(document.querySelector('img[data-role="backdrop"]')?.getAttribute('src')).toContain('sev.jpg');
  });

  it('uses the Xtream plot and backdrop without TMDB data', () => {
    wrap(
      <SeriesDetailView
        series={makeSeriesDetail({ plot: 'Trama del proveedor.', backdropUrl: 'https://provider/back.jpg', genres: ['Drama'] })}
        details={null}
      />,
    );
    expect(screen.getByTestId('series-synopsis').textContent).toBe('Trama del proveedor.');
    expect(document.querySelector('img[data-role="backdrop"]')?.getAttribute('src')).toBe('https://provider/back.jpg');
    expect(screen.getByText('Drama')).toBeTruthy();
    expect(screen.getAllByText('Sin datos de TMDB para este título')).toHaveLength(1);
    expect(screen.getByTestId('detail-meta').textContent).toBe('2022 · 1 temporada · 2 capítulos');
  });

  it('shows the cast row and trailer button when TMDB has them', () => {
    const onOpenTrailer = vi.fn();
    wrap(
      <SeriesDetailView
        series={makeSeriesDetail()}
        details={details({ cast: [{ id: 34544, name: 'Adam Scott', character: 'Mark', profileUrl: null }], trailerKey: 'xEQP4VVuyrY' })}
        onOpenTrailer={onOpenTrailer}
      />,
    );
    expect(screen.getByLabelText('Reparto y equipo')).toBeTruthy();
    expect(screen.getByText('Adam Scott')).toBeTruthy();
    screen.getByRole('button', { name: 'Tráiler' }).click();
    expect(onOpenTrailer).toHaveBeenCalledWith('xEQP4VVuyrY');
  });
});

describe('formatRuntimeMinutes', () => {
  it('formats hours and minutes in Spanish short form', () => {
    expect(formatRuntimeMinutes(142)).toBe('2 h 22 min');
    expect(formatRuntimeMinutes(120)).toBe('2 h');
    expect(formatRuntimeMinutes(45)).toBe('45 min');
  });

  it('returns null for missing or non-positive values', () => {
    expect(formatRuntimeMinutes(null)).toBeNull();
    expect(formatRuntimeMinutes(0)).toBeNull();
    expect(formatRuntimeMinutes(-5)).toBeNull();
  });
});
