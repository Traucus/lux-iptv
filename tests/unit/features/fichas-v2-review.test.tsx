// @vitest-environment happy-dom
/**
 * Review fixes of fichas v2 (detail page):
 *  - a series with one season marks each episode from the episode row (a
 *    single mark: it never moves Continuar), with no control nested in
 *    another;
 *  - the header counts seasons numbered 1 or more (specials apart);
 *  - the TMDB attribution is the last line whenever TMDB data is shown;
 *  - the trailer dialog closes when the route changes.
 */
import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useNavigate } from 'react-router-dom';

const listPositions = vi.fn();
const markWatchedMany = vi.fn();

vi.mock('react-tv-space-navigation', async () => (await import('./render-screen')).spatialNavigationMock);
vi.mock('../../../src/renderer/lib/api', async () => {
  const { mockApi } = await import('./mock-lux-api');
  return { createLuxAPI: () => mockApi };
});
vi.mock('../../../src/renderer/db/playback-resume', () => ({
  listPositions: () => listPositions(),
  markWatchedMany: (...args: unknown[]) => markWatchedMany(...args),
}));

import { DetailPage } from '../../../src/renderer/features/detail/DetailPage';
import { SeriesDetailView, headerSeasonCount } from '../../../src/renderer/features/detail/SeriesDetail';
import { MovieDetail } from '../../../src/renderer/features/detail/MovieDetail';
import { item, mockApi, resetMockApi } from './mock-lux-api';
import { disableIframeLoading, renderScreen } from './render-screen';
import { tmdbDetails } from '../../fixtures/tmdb-details';
import type { EnrichedCatalogItem, Episode, SeriesDetail } from '../../../src/shared/types/ipc';

function ep(id: number, season: number, episode: number): Episode {
  return { id, seriesId: 1, name: `Capítulo ${episode}`, url: '', season, episode, cover: null, addedAt: 0 };
}

const SERIES_ROW = { id: 1, name: 'Severance', url: '', groupTitle: null, cover: null, year: 2022 };
const ONE_SEASON = {
  series: SERIES_ROW,
  seasons: [{ seasonNumber: 1, episodes: [ep(11, 1, 1), ep(12, 1, 2)] }],
} as unknown as SeriesDetail;

function GoTo({ to }: { to: string }): React.ReactElement {
  const navigate = useNavigate();
  return <button onClick={() => navigate(to)}>ir</button>;
}

beforeAll(disableIframeLoading);

beforeEach(() => {
  vi.clearAllMocks();
  resetMockApi();
  listPositions.mockResolvedValue([]);
  markWatchedMany.mockResolvedValue(undefined);
});

describe('single-season series: per-episode mark', () => {
  it('marks and unmarks one episode from the episode row', () => {
    const onToggleEpisode = vi.fn();
    const positions = new Map([['episode:12', { position: 0, duration: 0, updatedAt: 0, watched: true }]]);
    render(<SeriesDetailView series={ONE_SEASON} positions={positions} onToggleEpisode={onToggleEpisode} />);

    const mark = screen.getByRole('button', { name: 'Marcar capítulo 1 como visto' });
    expect(mark.getAttribute('aria-pressed')).toBe('false');
    // The ✓ sits next to the card, never inside its selectable part.
    expect(mark.parentElement?.closest('[role="button"], button')).toBeNull();
    fireEvent.click(mark);
    expect(onToggleEpisode).toHaveBeenCalledWith(ONE_SEASON.seasons[0]!.episodes[0], true);

    const unmark = screen.getByRole('button', { name: 'Marcar capítulo 2 como no visto' });
    expect(unmark.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(unmark);
    expect(onToggleEpisode).toHaveBeenLastCalledWith(ONE_SEASON.seasons[0]!.episodes[1], false);
  });

  it('without the handler the row has no mark control', () => {
    render(<SeriesDetailView series={ONE_SEASON} />);
    expect(screen.queryByRole('button', { name: /Marcar capítulo/ })).toBeNull();
  });

  it('the detail page stores it as a single mark (Continuar does not move)', async () => {
    mockApi.catalog.getById.mockResolvedValue({ data: ONE_SEASON });
    renderScreen(<DetailPage />, { path: '/content/series/1', routePath: '/content/:type/:id' });
    fireEvent.click(await screen.findByRole('button', { name: 'Marcar capítulo 2 como visto' }));
    await waitFor(() => expect(markWatchedMany).toHaveBeenCalledWith([{ type: 'episode', id: 12 }], true, false));

    // The header control marks the whole series: a bulk mark.
    fireEvent.click(screen.getByRole('button', { name: 'Marcar como vista' }));
    await waitFor(() =>
      expect(markWatchedMany).toHaveBeenLastCalledWith(
        [
          { type: 'episode', id: 11 },
          { type: 'episode', id: 12 },
        ],
        true,
        true,
      ),
    );
  });
});

describe('header season count', () => {
  it('counts seasons 1 and up; specials only when alone', () => {
    expect(headerSeasonCount([{ seasonNumber: 1 }, { seasonNumber: 2 }, { seasonNumber: 0 }])).toBe(2);
    expect(headerSeasonCount([{ seasonNumber: 0 }])).toBe(1);
    expect(headerSeasonCount([])).toBe(0);
  });

  it('"2 temporadas" for seasons 1, 2 and Especiales', () => {
    const series = {
      series: SERIES_ROW,
      seasons: [
        { seasonNumber: 1, episodes: [ep(11, 1, 1)] },
        { seasonNumber: 2, episodes: [ep(21, 2, 1)] },
        { seasonNumber: 0, episodes: [ep(1, 0, 1)] },
      ],
    } as unknown as SeriesDetail;
    render(<SeriesDetailView series={series} />);
    expect(screen.getByTestId('detail-meta').textContent).toBe('2022 · 2 temporadas · 3 capítulos');
    // Specials are still in the row.
    expect(screen.getByText('Especiales')).toBeTruthy();
  });
});

describe('TMDB attribution footer', () => {
  const movie = item({ id: 3, name: 'Matrix' });

  it('is the last line with TMDB details, even without info or cast', () => {
    render(<MovieDetail item={movie} details={tmdbDetails({ overview: 'x' })} />);
    const line = screen.getByTestId('tmdb-attribution');
    expect(line.textContent).toContain('no está avalado ni certificado por TMDB');
    const article = document.querySelector('article');
    expect(article?.lastElementChild?.contains(line)).toBe(true);
    expect(screen.queryByText('Información')).toBeNull();
  });

  it('is absent without TMDB data, and present when a similar title has TMDB art', () => {
    const view = render(<MovieDetail item={movie} details={null} />);
    expect(screen.queryByTestId('tmdb-attribution')).toBeNull();
    view.unmount();

    const related: EnrichedCatalogItem[] = [
      {
        ...item({ id: 4, name: 'Otra' }),
        enrichmentStatus: 'enriched',
        overview: null,
        posterUrl: 'https://image.tmdb.org/t/p/w342/o.jpg',
        backdropUrl: null,
        voteAverage: null,
        runtime: null,
        genres: [],
      },
    ];
    renderScreen(<SeriesDetailView series={ONE_SEASON} details={null} related={related} />);
    expect(screen.getAllByTestId('tmdb-attribution')).toHaveLength(1);
  });
});

describe('trailer and route changes', () => {
  it('closes the trailer when the route changes to another title', async () => {
    mockApi.catalog.getById.mockResolvedValue({ data: { ...item({ id: 1, name: 'Matrix' }), contentType: 'movie' } });
    mockApi.tmdb.details.mockResolvedValue({ data: tmdbDetails({ trailerKey: 'vKQi3bBA1y8' }) });
    renderScreen(
      <>
        <DetailPage />
        <GoTo to="/content/movie/2" />
      </>,
      { path: '/content/movie/1', routePath: '/content/:type/:id' },
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Tráiler' }));
    expect(screen.getByRole('dialog')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'ir' }));
    await waitFor(() => expect(screen.getByTestId('location').textContent).toBe('/content/movie/2'));
    // Once the new title has loaded (the page stayed mounted), no trailer.
    expect(await screen.findByRole('button', { name: 'Tráiler' })).toBeTruthy();
    await waitFor(() => expect(mockApi.catalog.getById).toHaveBeenCalledWith({ type: 'movie', id: 2 }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
