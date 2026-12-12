// @vitest-environment happy-dom
/**
 * Routing tests for HashRouter + /watch/:type/:id PlayerPage.
 *
 * REQ-ROUTER-1: The renderer MUST use HashRouter so deep links work on file://
 * in packaged Electron builds.
 *
 * /watch/:type/:id MUST mount PlayerPage. Invalid type falls back to "/".
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import App from '../../src/renderer/App';

vi.mock('react-tv-space-navigation', () => ({
  SpatialNavigationFocusableView: ({
    children,
    onSelect,
    viewProps: _viewProps,
    ...rest
  }: {
    children: React.ReactNode;
    onSelect?: () => void;
    viewProps?: unknown;
  }) => React.createElement('div', { ...rest, onClick: onSelect }, children),
  SpatialNavigationRoot: ({ children }: { children: React.ReactNode }) =>
    React.createElement(React.Fragment, null, children),
  SpatialNavigationNode: ({ children }: { children: React.ReactNode }) =>
    React.createElement(React.Fragment, null, children),
  SpatialNavigationView: ({ children }: { children: React.ReactNode }) =>
    React.createElement(React.Fragment, null, children),
}));

const mockApi = vi.hoisted(() => ({
  catalog: {
    list: vi.fn().mockResolvedValue({ data: { items: [], total: 0 } }),
    getById: vi.fn().mockResolvedValue({
      data: { id: 42, name: 'Movie', url: 'https://origin.example/stream.m3u8', groupTitle: null, cover: null, year: 2020, contentType: 'movie', mediaFormat: 'hls', httpHeaders: {} },
    }),
    groups: vi.fn().mockResolvedValue({ data: [] }),
    grouped: vi.fn().mockResolvedValue({ data: { groups: [] } }),
    facets: vi.fn().mockResolvedValue({ data: { years: [], qualities: [], genres: [], pendingTmdb: 0 } }),
  },
  favorites: {
    list: vi.fn().mockResolvedValue({ data: { items: [] } }),
    has: vi.fn().mockResolvedValue({ data: false }),
    toggle: vi.fn(),
  },
  ingest: { start: vi.fn(), refresh: vi.fn(), cancel: vi.fn(), getProgress: vi.fn(), onProgress: vi.fn(() => () => undefined) },
  enrichment: { getStatus: vi.fn() },
  tmdb: {
    setKey: vi.fn(),
    hasKey: vi.fn().mockResolvedValue({ data: false }),
    clearKey: vi.fn(),
    details: vi.fn().mockResolvedValue({ error: { code: 'NOT_FOUND', message: 'no key' } }),
    season: vi.fn().mockResolvedValue({ error: { code: 'NOT_FOUND', message: 'no key' } }),
  },
  epg: { nowNext: vi.fn().mockResolvedValue({ data: { items: [] } }) },
  config: {
    saveCredentials: vi.fn(), loadCredentials: vi.fn(),
    hasSource: vi.fn().mockResolvedValue({ data: { configured: false } }),
    sourceSummary: vi.fn().mockResolvedValue({ data: { configured: false } }),
  },
  player: {
    getSource: vi.fn().mockResolvedValue({ data: { type: 'movie', id: 42, mediaFormat: 'hls' } }),
    play: vi.fn().mockResolvedValue({ data: { engine: 'libmpv' } }),
    stop: vi.fn().mockResolvedValue({ data: { stopped: true } }),
    reportError: vi.fn(), reportProgress: vi.fn(), getNextEpisode: vi.fn(),
  },
}));
vi.mock('../../src/renderer/lib/api', () => ({ createLuxAPI: () => mockApi }));
vi.mock('../../src/renderer/db/playback-resume', () => ({
  listPositions: vi.fn().mockResolvedValue([]),
  getPosition: vi.fn().mockResolvedValue(null),
}));
vi.mock('../../src/renderer/db/position-throttler', () => ({
  createPositionThrottler: () => ({
    throttle: vi.fn(),
    flush: vi.fn().mockResolvedValue(undefined),
    leave: vi.fn().mockResolvedValue(undefined),
  }),
}));
vi.mock('../../src/renderer/components/organisms/VideoPlayer', () => ({
  VideoPlayer: ({ source }: { source: { url: string } }) =>
    React.createElement('div', { 'data-testid': 'video-player', 'data-src': source.url }),
}));
vi.mock('../../src/renderer/features/ingest/IngestProgressHost', () => ({ IngestProgressHost: () => null }));

beforeEach(() => {
  // HashRouter reads window.location.hash; reset to a known state.
  window.location.hash = '';
});

afterEach(() => {
  cleanup();
  window.location.hash = '';
});

/**
 * Compile-time + import-side guard: confirms the App component uses HashRouter
 * (not BrowserRouter). This is the cheapest way to assert REQ-ROUTER-1 without
 * standing up Electron + Playwright.
 *
 * We grep the source text of `src/renderer/App.tsx` for the symbol. This is
 * intentionally a STRING-based assertion because react-router-dom exports both
 * names from the same package, so a runtime import in this test cannot
 * distinguish which one the App picks up.
 */
describe('App.tsx router selection', () => {
  it('imports HashRouter and does NOT import BrowserRouter', async () => {
    const { readFile } = await import('node:fs/promises');
    const { fileURLToPath } = await import('node:url');
    const path = await import('node:path');
    const here = path.dirname(fileURLToPath(import.meta.url));
    const appPath = path.resolve(here, '../../src/renderer/App.tsx');
    const source = await readFile(appPath, 'utf8');

    // REQ-ROUTER-1: HashRouter must be the chosen router. We match the
    // JSX / import usage specifically (a token boundary on either side), so
    // docstring references like "HashRouter (not BrowserRouter)" don't trip
    // the negative assertion.
    expect(source).toMatch(/from ['"]react-router-dom['"]/);
    expect(source).toMatch(/\bHashRouter\b/);
    expect(source).not.toMatch(/import\s+\{[^}]*\bBrowserRouter\b/);
    expect(source).not.toMatch(/<BrowserRouter\b/);
  });

  it('declares the /watch/:type/:id route', async () => {
    const { readFile } = await import('node:fs/promises');
    const { fileURLToPath } = await import('node:url');
    const path = await import('node:path');
    const here = path.dirname(fileURLToPath(import.meta.url));
    const appPath = path.resolve(here, '../../src/renderer/App.tsx');
    const source = await readFile(appPath, 'utf8');

    expect(source).toMatch(/path=["']\/watch\/:type\/:id["']/);
    expect(source).toMatch(/import \{ PlayerPage \}/);
    expect(source).not.toMatch(/import \{ PlayerPlaceholder \}/);
    expect(source).toMatch(/element=\{<PlayerPage/);
  });

  it('declares the /epg route', async () => {
    const { readFile } = await import('node:fs/promises');
    const { fileURLToPath } = await import('node:url');
    const path = await import('node:path');
    const here = path.dirname(fileURLToPath(import.meta.url));
    const appPath = path.resolve(here, '../../src/renderer/App.tsx');
    const source = await readFile(appPath, 'utf8');
    expect(source).toMatch(/path=["']\/epg["']/);
    expect(source).toMatch(/element=\{<EpgPage/);
  });
});

function renderApp(): void {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  render(
    <QueryClientProvider client={qc}>
      <App />
    </QueryClientProvider>,
  );
}

/**
 * App shell: the sidebar is a sibling of the only scrolling element (the
 * content <main>), so scrolling a long section never moves it. The shell
 * takes the window height and does not scroll itself.
 */
describe('App shell keeps the sidebar while the content scrolls', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockApi.catalog.list.mockResolvedValue({ data: { items: [], total: 0 } });
    mockApi.catalog.grouped.mockResolvedValue({ data: { groups: [] } });
    mockApi.catalog.getById.mockResolvedValue({
      data: { id: 42, name: 'Movie', url: 'https://origin.example/stream.m3u8', groupTitle: null, cover: null, year: 2020, contentType: 'movie', mediaFormat: 'hls', httpHeaders: {} },
    });
    mockApi.config.hasSource.mockResolvedValue({ data: { configured: false } });
    mockApi.config.sourceSummary.mockResolvedValue({ data: { configured: false } });
    mockApi.favorites.list.mockResolvedValue({ data: { items: [] } });
    mockApi.favorites.has.mockResolvedValue({ data: false });
    mockApi.tmdb.details.mockResolvedValue({ error: { code: 'NOT_FOUND', message: 'no key' } });
  });

  function expectShell(): void {
    const shell = screen.getByTestId('app-shell');
    const sidebar = screen.getByTestId('app-sidebar');
    const content = screen.getByTestId('app-shell-content');
    expect(shell.className).toContain('h-screen');
    expect(shell.className).toContain('overflow-hidden');
    expect(sidebar.parentElement).toBe(shell);
    expect(content.parentElement).toBe(shell);
    expect(content.contains(sidebar)).toBe(false);
    expect(content.className).toContain('overflow-y-auto');
    expect(sidebar.className).not.toContain('overflow-y-auto');
  }

  it.each([
    ['#/', 'Inicio'],
    ['#/movies', 'Películas'],
    ['#/series', 'Series'],
    ['#/live', 'En vivo'],
    ['#/favorites', 'Favoritos'],
    ['#/epg', 'Guía'],
    ['#/ingest', 'Ajustes'],
  ])('renders %s inside the shell with %s lit', async (hash, label) => {
    window.location.hash = hash;
    renderApp();
    await waitFor(() => expect(screen.getByTestId('app-shell')).toBeTruthy());
    expectShell();
    expect(screen.getByLabelText(label).querySelector('[data-active]')).toBeTruthy();
  });

  it('renders the sidebar on the movie detail and navigates from it', async () => {
    window.location.hash = '#/content/movie/42';
    renderApp();
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Movie' })).toBeTruthy());
    expectShell();
    screen.getByLabelText('Series').click();
    await waitFor(() => expect(window.location.hash).toBe('#/series'));
  });

  it('renders the season page inside the shell with Series lit', async () => {
    mockApi.catalog.getById.mockResolvedValueOnce({
      data: {
        series: { id: 7, name: 'Serie', url: '', groupTitle: null, cover: null, year: 2020 },
        seasons: [{ seasonNumber: 2, episodes: [{ id: 701, seriesId: 7, name: 'Uno', url: '', season: 2, episode: 1, cover: null, addedAt: 0 }] }],
      },
    });
    window.location.hash = '#/content/series/7/temporada/2';
    renderApp();
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Temporada 2' })).toBeTruthy());
    expectShell();
    expect(screen.getByLabelText('Series').querySelector('[data-active]')).toBeTruthy();
  });

  it('does not render the sidebar during playback', async () => {
    window.location.hash = '#/watch/movie/42';
    renderApp();
    await waitFor(() => expect(screen.getByTestId('video-player')).toBeTruthy());
    expect(screen.queryByTestId('app-sidebar')).toBeNull();
    expect(screen.queryByTestId('app-shell')).toBeNull();
  });
});

describe('App /watch mounts PlayerPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockApi.catalog.list.mockResolvedValue({ data: { items: [], total: 0 } });
    mockApi.catalog.getById.mockResolvedValue({
      data: { id: 42, name: 'Movie', url: 'https://origin.example/stream.m3u8', groupTitle: null, cover: null, year: 2020, contentType: 'movie', mediaFormat: 'hls', httpHeaders: {} },
    });
    mockApi.config.hasSource.mockResolvedValue({ data: { configured: false } });
    mockApi.config.sourceSummary.mockResolvedValue({ data: { configured: false } });
    mockApi.player.getSource.mockImplementation(async (input: { type: string; id: number }) => ({
      data: { type: input.type, id: input.id, mediaFormat: 'hls' },
    }));
    mockApi.player.play.mockResolvedValue({ data: { engine: 'libmpv' } });
    mockApi.player.stop.mockResolvedValue({ data: { stopped: true } });
  });

  it('mounts video-player at #/watch/movie/42 and does not render the placeholder', async () => {
    window.location.hash = '#/watch/movie/42';
    renderApp();

    await waitFor(() => {
      expect(screen.getByTestId('video-player')).toBeTruthy();
    });
    expect(screen.queryByTestId('player-placeholder')).toBeNull();
  });

  it('redirects to "/" when type is invalid', async () => {
    window.location.hash = '#/watch/invalid/42';
    renderApp();

    await waitFor(() => {
      expect(window.location.hash === '#/' || window.location.hash === '').toBe(true);
    });
    expect(screen.queryByTestId('player-placeholder')).toBeNull();
    expect(screen.queryByTestId('video-player')).toBeNull();
  });

  it('plays live via libmpv at #/watch/live/9', async () => {
    mockApi.catalog.getById.mockResolvedValue({
      data: {
        id: 9, name: 'CNN', url: 'https://origin.example/live.m3u8', groupTitle: null,
        cover: null, year: null, contentType: 'live', mediaFormat: 'hls', httpHeaders: {},
      },
    });
    window.location.hash = '#/watch/live/9';
    renderApp();
    await waitFor(() => {
      expect(mockApi.player.play).toHaveBeenCalledWith({ type: 'live', id: 9 });
    });
    expect(screen.getByTestId('video-player')).toBeTruthy();
  });

  it('plays movie via libmpv at #/watch/movie/42', async () => {
    window.location.hash = '#/watch/movie/42';
    renderApp();
    await waitFor(() => {
      expect(mockApi.player.play).toHaveBeenCalledWith({ type: 'movie', id: 42 });
    });
    expect(screen.getByTestId('video-player')).toBeTruthy();
  });

  it('plays episode via libmpv at #/watch/episode/501', async () => {
    window.location.hash = '#/watch/episode/501';
    renderApp();
    await waitFor(() => {
      expect(mockApi.player.play).toHaveBeenCalledWith({ type: 'episode', id: 501 });
    });
    expect(mockApi.catalog.getById).not.toHaveBeenCalled();
    expect(screen.getByTestId('video-player')).toBeTruthy();
  });

  it('resolves #/watch/series/7 to episode 101 not 102', async () => {
    mockApi.catalog.getById.mockResolvedValue({
      data: {
        series: {
          id: 7, name: 'Show', url: 'https://origin.example/series', groupTitle: null,
          cover: null, year: 2020, contentType: 'series', mediaFormat: 'hls', httpHeaders: {},
        },
        seasons: [{
          seasonNumber: 1,
          episodes: [
            { id: 102, seriesId: 7, name: 'E2', url: 'https://origin.example/ep102.m3u8', season: 1, episode: 2, cover: null, addedAt: 0 },
            { id: 101, seriesId: 7, name: 'E1', url: 'https://origin.example/ep101.m3u8', season: 1, episode: 1, cover: null, addedAt: 0 },
          ],
        }],
      },
    });
    window.location.hash = '#/watch/series/7';
    renderApp();
    await waitFor(() => {
      expect(mockApi.player.play).toHaveBeenCalledWith({ type: 'episode', id: 101 });
    });
    expect(mockApi.player.play).not.toHaveBeenCalledWith({ type: 'episode', id: 102 });
    expect(mockApi.player.play).not.toHaveBeenCalledWith({ type: 'series', id: 7 });
  });
});
