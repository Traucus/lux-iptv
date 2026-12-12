// @vitest-environment happy-dom
/**
 * Fichas v2 header and "Información" panel: movie and series meta (tagline,
 * years, status, counts, age rating, votes), missing values left out, the
 * info rows and "Reparto y equipo", poster caption and badge, and the
 * "Marcar como vista" toggle.
 */
import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { render as rtlRender, screen, fireEvent, within } from '@testing-library/react';

function render(ui: React.ReactElement): ReturnType<typeof rtlRender> {
  return rtlRender(ui);
}

vi.mock('react-tv-space-navigation', async () => (await import('./render-screen')).spatialNavigationMock);
vi.mock('../../../src/renderer/lib/api', async () => {
  const { mockApi } = await import('./mock-lux-api');
  return { createLuxAPI: () => mockApi };
});

import { MovieDetail } from '../../../src/renderer/features/detail/MovieDetail';
import { SeriesDetailView } from '../../../src/renderer/features/detail/SeriesDetail';
import { formatReleaseDate, formatVote, yearRange } from '../../../src/renderer/features/detail/detail-info';
import { tmdbDetails } from '../../fixtures/tmdb-details';
import type { CatalogItem, Episode, SeriesDetail } from '../../../src/shared/types/ipc';

const movie: CatalogItem = {
  id: 1,
  name: 'The Matrix',
  url: '',
  groupTitle: null,
  cover: null,
  year: 1999,
  contentType: 'movie',
  mediaFormat: 'unknown',
  containerExtension: '',
  directSource: '',
  httpHeaders: {},
};

const MOVIE_DETAILS = tmdbDetails({
  posterUrl: 'https://image.tmdb.org/t/p/w500/p.jpg',
  year: 1999,
  runtime: 136,
  voteAverage: 8.2,
  voteCount: 26045,
  ageRating: 'R',
  tagline: 'Bienvenido al mundo real.',
  directors: [
    { id: 9339, name: 'Lilly Wachowski', job: 'Director', profileUrl: null },
    { id: 9340, name: 'Lana Wachowski', job: 'Director', profileUrl: null },
  ],
  writers: [{ id: 9339, name: 'Lilly Wachowski', job: 'Writer', profileUrl: null }],
  releaseDate: '1999-03-31',
  countries: ['Estados Unidos de América'],
  originalTitle: 'The Matrix',
  originalLanguage: 'Inglés',
  cast: [{ id: 6384, name: 'Keanu Reeves', character: 'Neo', profileUrl: null }],
});

function infoRows(): Record<string, string> {
  const list = screen.getByTestId('detail-info');
  const out: Record<string, string> = {};
  for (const term of Array.from(list.querySelectorAll('dt'))) {
    out[term.textContent ?? ''] = term.nextElementSibling?.textContent ?? '';
  }
  return out;
}

describe('movie header (v2)', () => {
  it('shows tagline, year, runtime, age rating and votes, and the info rows', () => {
    render(<MovieDetail item={movie} details={MOVIE_DETAILS} />);
    expect(screen.getByRole('heading', { level: 1 }).className).toContain('text-display-lg');
    expect(screen.getByTestId('detail-tagline').textContent).toBe('Bienvenido al mundo real.');
    expect(screen.getByTestId('detail-meta').textContent).toBe('1999 · 2 h 16 min · R · ★ 8.2 (26.045 votos)');
    expect(document.querySelector('img[data-role="poster"]')?.className).toContain('h-[300px]');
    expect(infoRows()).toEqual({
      Dirección: 'Lilly Wachowski, Lana Wachowski',
      Guion: 'Lilly Wachowski',
      Estreno: '31 de marzo de 1999',
      País: 'Estados Unidos de América',
      'Título original': 'The Matrix',
      'Idioma original': 'Inglés',
    });
    // Cast first, then the directors, with their role.
    const people = within(screen.getByLabelText('Reparto y equipo'));
    const names = people.getAllByText(/Keanu Reeves|Wachowski/).map((el) => el.textContent);
    expect(names).toEqual(['Keanu Reeves', 'Lilly Wachowski', 'Lana Wachowski']);
    expect(people.getAllByText('Dirección')).toHaveLength(2);
  });

  it('leaves out what TMDB does not have', () => {
    render(<MovieDetail item={movie} details={tmdbDetails({ year: 1999, originalTitle: 'The Matrix' })} />);
    expect(screen.getByTestId('detail-meta').textContent).toBe('1999');
    expect(screen.queryByTestId('detail-tagline')).toBeNull();
    expect(infoRows()).toEqual({ 'Título original': 'The Matrix' });
    expect(screen.queryByLabelText('Reparto y equipo')).toBeNull();
  });

  it('"Marcar como vista" toggles, and a watched movie says "Vista"', () => {
    const onToggle = vi.fn();
    const { rerender } = render(<MovieDetail item={movie} details={MOVIE_DETAILS} onToggleWatched={onToggle} />);
    fireEvent.click(screen.getByRole('button', { name: 'Marcar como vista' }));
    expect(onToggle).toHaveBeenCalledWith(true);
    expect(screen.queryByTestId('poster-caption')).toBeNull();

    rerender(
      <MovieDetail
        item={movie}
        details={MOVIE_DETAILS}
        onToggleWatched={onToggle}
        onPlay={() => undefined}
        savedPosition={{ position: 0, duration: 0, updatedAt: 1, watched: true }}
      />,
    );
    const toggle = screen.getByRole('button', { name: /Vista/ });
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByTestId('poster-caption').textContent).toBe('Vista');
    expect(screen.getByRole('button', { name: /▶ Reproducir/ })).toBeTruthy();
    fireEvent.click(toggle);
    expect(onToggle).toHaveBeenLastCalledWith(false);
  });
});

function ep(id: number, season: number, episode: number): Episode {
  return { id, seriesId: 1, name: `E${episode}`, url: '', season, episode, cover: null, addedAt: 0 };
}

const SERIES: SeriesDetail = {
  series: { ...movie, id: 7, name: 'Yellowstone', year: 2018, contentType: 'series' },
  seasons: [{ seasonNumber: 1, episodes: [ep(11, 1, 1), ep(12, 1, 2)] }, { seasonNumber: 2, episodes: [ep(21, 2, 1)] }],
};

const SERIES_DETAILS = tmdbDetails({
  posterUrl: 'https://image.tmdb.org/t/p/w500/y.jpg',
  firstAirYear: 2018,
  lastAirYear: 2024,
  seriesStatus: 'Finalizada',
  ageRating: 'TV-MA',
  voteAverage: 8.2,
  voteCount: 1,
  creators: [{ id: 77, name: 'Taylor Sheridan', job: null, profileUrl: null }],
  networks: ['Paramount Network'],
  originalLanguage: 'Inglés',
});

describe('series header (v2)', () => {
  it('shows years, status, seasons, episodes, age rating and votes, and the info rows', () => {
    render(<SeriesDetailView series={SERIES} details={SERIES_DETAILS} />);
    expect(screen.getByTestId('detail-meta').textContent).toBe(
      '2018–2024 · Finalizada · 2 temporadas · 3 capítulos · TV-MA · ★ 8.2 (1 voto)',
    );
    expect(infoRows()).toEqual({
      Creadores: 'Taylor Sheridan',
      Cadena: 'Paramount Network',
      Estado: 'Finalizada',
      'Idioma original': 'Inglés',
    });
    expect(within(screen.getByLabelText('Reparto y equipo')).getByText('Creación')).toBeTruthy();
  });

  it('poster badge counts unwatched episodes, then ✓ and "Vista"; the toggle marks every episode', () => {
    const onToggle = vi.fn();
    const partial = new Map([['episode:11', { position: 950, duration: 1000, updatedAt: 1 }]]);
    const { rerender } = render(
      <SeriesDetailView series={SERIES} details={SERIES_DETAILS} positions={partial} onToggleWatched={onToggle} />,
    );
    const header = within(screen.getByTestId('detail-header'));
    expect(header.getByTestId('watch-badge').textContent).toBe('2');
    expect(header.getByTestId('poster-caption').textContent).toBe('En progreso — T1 · E2');
    fireEvent.click(screen.getByRole('button', { name: 'Marcar como vista' }));
    expect(onToggle).toHaveBeenCalledWith([SERIES.seasons[0]?.episodes[0], SERIES.seasons[0]?.episodes[1], SERIES.seasons[1]?.episodes[0]], true);

    const all = new Map(
      [11, 12, 21].map((id, index) => [`episode:${id}`, { position: 0, duration: 0, updatedAt: index, watched: true }]),
    );
    rerender(<SeriesDetailView series={SERIES} details={SERIES_DETAILS} positions={all} onToggleWatched={onToggle} />);
    expect(header.getByTestId('watch-badge').getAttribute('data-state')).toBe('watched');
    expect(header.getByTestId('poster-caption').textContent).toBe('Vista');
    fireEvent.click(screen.getByRole('button', { name: /Vista/, pressed: true }));
    expect(onToggle).toHaveBeenLastCalledWith(expect.any(Array), false);
  });
});

describe('detail-info helpers', () => {
  it('formats votes, release dates and year ranges', () => {
    expect(formatVote(null, 10)).toBeNull();
    expect(formatVote(7, null)).toBe('★ 7.0');
    expect(formatVote(7, 0)).toBe('★ 7.0');
    expect(formatReleaseDate('2026-12-12')).toBe('12 de diciembre de 2026');
    expect(formatReleaseDate('no')).toBeNull();
    expect(formatReleaseDate(null)).toBeNull();
    expect(yearRange(2018, 2018)).toBe('2018');
    expect(yearRange(2018, null)).toBe('2018');
    expect(yearRange(null, 2020)).toBe('2020');
    expect(yearRange(null, null)).toBeNull();
  });
});
