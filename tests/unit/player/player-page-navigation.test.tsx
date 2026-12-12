// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import React from 'react';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const mockApi = vi.hoisted(() => ({
  catalog: { getById: vi.fn() },
  player: { getSource: vi.fn(), play: vi.fn(), stop: vi.fn(), seek: vi.fn(), setFullScreen: vi.fn() },
}));
const getPosition = vi.hoisted(() => vi.fn());

vi.mock('../../../src/renderer/lib/api', () => ({ createLuxAPI: () => mockApi }));
vi.mock('../../../src/renderer/db/playback-resume', () => ({
  getPosition,
}));
vi.mock('../../../src/renderer/db/position-throttler', () => ({
  createPositionThrottler: () => ({
    throttle: vi.fn(),
    flush: vi.fn().mockResolvedValue(undefined),
    leave: vi.fn().mockResolvedValue(undefined),
  }),
}));
vi.mock('../../../src/renderer/components/organisms/VideoPlayer', () => ({
  VideoPlayer: (props: {
    source: { title?: string };
    obscured?: boolean;
    onBack?: () => void;
    onNextEpisode?: (episode: { id: number }) => void;
  }) =>
    React.createElement(
      'div',
      { 'data-testid': 'video-player', 'data-obscured': String(Boolean(props.obscured)) },
      React.createElement('h1', null, props.source.title),
      React.createElement('button', { onClick: props.onBack }, 'back'),
      React.createElement('button', { onClick: () => props.onNextEpisode?.({ id: 502 }) }, 'next'),
    ),
}));

import { PlayerPage } from '../../../src/renderer/features/player/PlayerPage';

function Where(): React.ReactElement {
  return <div data-testid="where">{useLocation().pathname}</div>;
}

function Start(): React.ReactElement {
  const navigate = useNavigate();
  return <button onClick={() => navigate('/watch/episode/501')}>open</button>;
}

function renderAt(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Where />
        <Routes>
          <Route path="/watch/:type/:id" element={<PlayerPage />} />
          <Route path="/detail" element={<Start />} />
          <Route path="*" element={<div />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const where = () => screen.getByTestId('where').textContent;
const press = async (name: string) => fireEvent.click(await screen.findByRole('button', { name }));

beforeEach(() => {
  vi.clearAllMocks();
  getPosition.mockResolvedValue(null);
  mockApi.catalog.getById.mockResolvedValue({ data: { id: 42, name: 'Dune' } });
  mockApi.player.getSource.mockResolvedValue({ data: { mediaFormat: 'unknown', title: 'Dune' } });
  mockApi.player.play.mockResolvedValue({ data: { engine: 'libmpv' } });
  mockApi.player.stop.mockResolvedValue({ data: { stopped: true } });
  mockApi.player.setFullScreen.mockResolvedValue({ data: { fullscreen: false } });
});

describe('PlayerPage exits', () => {
  it('passes the content title to the player', async () => {
    renderAt('/watch/movie/42');
    expect(await screen.findByRole('heading', { name: 'Dune' })).toBeInTheDocument();
  });

  it.each([
    ['/watch/live/9', '/live'],
    ['/watch/movie/42', '/movies'],
    ['/watch/episode/501', '/series'],
  ])('Back on a directly opened %s goes to %s', async (path, list) => {
    renderAt(path);
    await press('back');
    expect(where()).toBe(list);
  });

  it('Back returns to the previous screen, even after moving to the next episode', async () => {
    renderAt('/detail');
    await press('open');
    await press('next');
    await waitFor(() => expect(where()).toBe('/watch/episode/502'));
    await press('back');
    expect(where()).toBe('/detail');
  });

  it('Back goes to the list after next episode on a directly opened episode', async () => {
    renderAt('/watch/episode/501');
    await press('next');
    await waitFor(() => expect(where()).toBe('/watch/episode/502'));
    await press('back');
    expect(where()).toBe('/series');
  });

  it('leaves fullscreen when the player closes', async () => {
    const view = renderAt('/watch/movie/42');
    await screen.findByTestId('video-player');
    view.unmount();
    expect(mockApi.player.setFullScreen).toHaveBeenCalledWith({ fullscreen: false });
  });

  it('asks the player to hide the video while the resume dialog is open', async () => {
    getPosition.mockResolvedValue({ position: 120, duration: 3600 });
    renderAt('/watch/movie/42');
    await screen.findByText('Resume Playback?');
    expect(screen.getByTestId('video-player')).toHaveAttribute('data-obscured', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Restart' }));
    expect(screen.getByTestId('video-player')).toHaveAttribute('data-obscured', 'false');
  });
});
