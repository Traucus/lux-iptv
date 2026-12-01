// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

void React;

import { createPlayerApiMock, stubSurfaceLayout } from './player-api-mock';
import { OSD_HWND_INSET } from '../../../src/shared/player-chrome';

const mock = vi.hoisted(() => ({ api: null as null | Record<string, unknown> }));
vi.mock('../../../src/renderer/lib/api', () => ({
  createLuxAPI: () => ({ player: mock.api }),
}));

import { VideoPlayer } from '../../../src/renderer/components/organisms/VideoPlayer';

const movie = { url: '', mediaFormat: 'unknown' as const, type: 'movie' as const };
const episode = { url: '', mediaFormat: 'unknown' as const, type: 'episode' as const };
const current = {
  id: 501, seriesId: 7, name: 'E1', url: '', season: 1, episode: 1, cover: null, addedAt: 0,
};
let api: ReturnType<typeof createPlayerApiMock>;
let restoreLayout: () => void;

const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const lastSurface = () => api.setSurface.mock.calls.at(-1)?.[0];

beforeEach(() => {
  vi.useFakeTimers();
  api = createPlayerApiMock();
  mock.api = api;
  restoreLayout = stubSurfaceLayout({ width: 1280, height: 800, scale: 1.5 });
});

afterEach(() => {
  restoreLayout();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('next episode card', () => {
  async function mountNearTheEnd() {
    api.getStatus.mockResolvedValue({
      data: { currentTime: 96, duration: 100, buffered: 100, fullscreen: false },
    });
    api.getNextEpisode.mockResolvedValue({ data: { ...current, id: 502, episode: 2, name: 'E2' } });
    render(<VideoPlayer source={episode} currentEpisode={current} showNextEpisodeCard />);
    await wait(0);
  }

  it('makes the video leave room for it', async () => {
    await mountNearTheEnd();
    expect(screen.getByTestId('next-episode-card')).toBeInTheDocument();
    expect(lastSurface()).toMatchObject({ x: 0, width: (1280 - 368) * 1.5 });
  });

  it('sits above the bottom OSD band so its buttons can be clicked', async () => {
    await mountNearTheEnd();
    const bottom = parseFloat(screen.getByTestId('next-episode-card').style.bottom);
    expect(bottom).toBeGreaterThanOrEqual(OSD_HWND_INSET.bottom);
  });
});

describe('notices', () => {
  it('are seen even when the file dialog outlasts the OSD', async () => {
    api.pickSubtitle.mockImplementation(
      () =>
        new Promise((resolve) => {
          setTimeout(() => resolve({ error: { code: 'INTERNAL', message: 'x' } }), 20000);
        }),
    );
    render(<VideoPlayer source={movie} />);
    await wait(0);
    fireEvent.click(screen.getByTestId('osd-load-subtitle'));
    await wait(20000);
    expect(screen.getByTestId('player-notice')).toHaveTextContent('Could not load the subtitle file');
    await wait(10000);
    expect(screen.queryByTestId('osd-controls')).not.toBeInTheDocument();
  });
});

describe('a list whose tracks disappear', () => {
  it('closes and gives the video back', async () => {
    render(<VideoPlayer source={movie} />);
    await wait(0);
    fireEvent.click(screen.getByTestId('osd-audio-button'));
    api.state.audio = [{ id: 1, name: 'English', selected: true }];
    await wait(1100);
    expect(screen.queryByTestId('track-selector-modal')).not.toBeInTheDocument();
    expect(lastSurface()).toMatchObject({ visible: true });
    await wait(6000);
    expect(screen.queryByTestId('osd-controls')).not.toBeInTheDocument();
  });
});

describe('pointer activity', () => {
  const move = (screenX: number, screenY: number) =>
    act(async () => {
      document.dispatchEvent(new MouseEvent('mousemove', { screenX, screenY }));
      await vi.advanceTimersByTimeAsync(0);
    });

  it('ignores a move event from a pointer that did not move', async () => {
    render(<VideoPlayer source={movie} />);
    await move(300, 200);
    await wait(4100);
    // Windows can send this when the video window changes size under the cursor.
    await move(300, 200);
    expect(screen.queryByTestId('osd-controls')).not.toBeInTheDocument();
    await move(301, 200);
    expect(screen.getByTestId('osd-controls')).toBeInTheDocument();
  });
});

describe('Escape', () => {
  it('is read before the open list handles the same key', async () => {
    const add = vi.spyOn(window, 'addEventListener');
    render(<VideoPlayer source={movie} />);
    await wait(0);
    // In a browser the list can close between two listeners, so this one captures.
    expect(add).toHaveBeenCalledWith('keydown', expect.any(Function), true);
  });
});

describe('native video output', () => {
  it('forces the GPU output only when there is a window to draw into', () => {
    const addon = readFileSync(join(__dirname, '../../../native/lux-libmpv/src/addon.cc'), 'utf8');
    expect(addon).toMatch(/if \(embed_\) \{\s*g_api\.set_option_string\(ctx_, "vo", "gpu"\);/);
  });
});
