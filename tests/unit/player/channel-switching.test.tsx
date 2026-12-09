// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { createPlayerApiMock } from './player-api-mock';

void React;

const mocks = vi.hoisted(() => ({
  player: null as unknown as ReturnType<typeof createPlayerApiMock>,
  catalog: {
    getById: vi.fn(),
    list: vi.fn(),
    groups: vi.fn(),
  },
  getStats: vi.fn(),
}));

vi.mock('../../../src/renderer/lib/api', () => ({
  createLuxAPI: () => ({
    player: { ...mocks.player, getStats: mocks.getStats },
    catalog: mocks.catalog,
  }),
}));

import { VideoPlayer } from '../../../src/renderer/components/organisms/VideoPlayer';
import { neighbourIds } from '../../../src/renderer/components/organisms/video-player/use-channel-list';
import { formatStats } from '../../../src/renderer/components/organisms/video-player/side-panel';
import {
  readTrackLanguages,
  rememberAudioTrack,
  rememberSubtitleTrack,
} from '../../../src/renderer/components/organisms/video-player/track-language';
import { surfaceInsets, SIDE_PANEL_WIDTH } from '../../../src/shared/player-chrome';

const news = [
  { id: 10, name: 'Canal A' },
  { id: 11, name: 'Canal B' },
  { id: 12, name: 'Canal C' },
];
const sports = [{ id: 20, name: 'Deportes 1' }];

const live = (id: number) => ({
  url: '',
  mediaFormat: 'hls' as const,
  type: 'live' as const,
  engine: 'libmpv' as const,
  title: 'Canal',
  id,
});

beforeEach(() => {
  mocks.player = createPlayerApiMock();
  mocks.catalog.getById.mockResolvedValue({ data: { id: 12, name: 'Canal C', groupTitle: 'Noticias' } });
  mocks.catalog.groups.mockResolvedValue({ data: ['Deportes', 'Noticias'] });
  mocks.catalog.list.mockImplementation(async ({ groupTitle }: { groupTitle?: string }) => ({
    data: { items: groupTitle === 'Deportes' ? sports : news, total: 0 },
  }));
  mocks.getStats.mockResolvedValue({
    data: {
      downloadBytesPerSecond: 1_250_000,
      bufferedSeconds: 20,
      width: 1920,
      height: 1080,
      videoCodec: 'h264',
      hardwareDecoding: 'd3d11va',
      droppedFrames: 0,
    },
  });
  window.localStorage.clear();
});

describe('neighbourIds', () => {
  it('wraps around the category', () => {
    expect(neighbourIds(news, 12)).toEqual({ previousId: 11, nextId: 10 });
    expect(neighbourIds(news, 10)).toEqual({ previousId: 12, nextId: 11 });
  });

  it('has nowhere to go with one channel or an unknown one', () => {
    expect(neighbourIds(sports, 20)).toEqual({ previousId: null, nextId: null });
    expect(neighbourIds(news, 99)).toEqual({ previousId: null, nextId: null });
  });
});

describe('channel switching in the player', () => {
  it('next on the last channel plays the first one of its category', async () => {
    const onSelectChannel = vi.fn();
    render(<VideoPlayer source={live(12)} onSelectChannel={onSelectChannel} />);
    await waitFor(() => expect(screen.getByTestId('osd-channel-next')).toBeEnabled());
    fireEvent.click(screen.getByTestId('osd-channel-next'));
    expect(onSelectChannel).toHaveBeenCalledWith(10);
  });

  it('the Up and Down keys switch channels', async () => {
    const onSelectChannel = vi.fn();
    render(<VideoPlayer source={live(12)} onSelectChannel={onSelectChannel} />);
    await waitFor(() => expect(screen.getByTestId('osd-channel-previous')).toBeEnabled());
    fireEvent.keyDown(window, { key: 'ArrowUp' });
    fireEvent.keyDown(window, { key: 'ArrowDown' });
    expect(onSelectChannel.mock.calls).toEqual([[11], [10]]);
  });

  it('browsing another category in the panel does not stop playback', async () => {
    const onSelectChannel = vi.fn();
    render(<VideoPlayer source={live(12)} onSelectChannel={onSelectChannel} />);
    await waitFor(() => expect(screen.getByTestId('osd-channel-next')).toBeEnabled());
    fireEvent.click(screen.getByTestId('osd-channels'));
    expect(screen.getByTestId('channel-option-12')).toHaveAttribute('aria-current', 'true');

    fireEvent.change(screen.getByTestId('channels-group-select'), { target: { value: 'Deportes' } });
    await waitFor(() => expect(screen.getByTestId('channel-option-20')).toBeInTheDocument());
    expect(mocks.player.stop).not.toHaveBeenCalled();
    expect(onSelectChannel).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('channel-option-20'));
    expect(onSelectChannel).toHaveBeenCalledWith(20);
  });

  it('with the panel open the arrows stay in the panel and Escape closes it', async () => {
    const onSelectChannel = vi.fn();
    render(<VideoPlayer source={live(12)} onSelectChannel={onSelectChannel} />);
    await waitFor(() => expect(screen.getByTestId('osd-channel-next')).toBeEnabled());
    fireEvent.click(screen.getByTestId('osd-channels'));
    fireEvent.keyDown(window, { key: 'ArrowDown' });
    expect(onSelectChannel).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('channels-panel')).not.toBeInTheDocument();
    expect(mocks.player.setFullScreen).not.toHaveBeenCalledWith({ fullscreen: false });
  });

  it('the arrows do not switch channels while a list is open', async () => {
    const onSelectChannel = vi.fn();
    mocks.player.state.audio = [
      { id: 1, name: 'English', selected: true },
      { id: 2, name: 'Spanish' },
    ];
    render(<VideoPlayer source={live(12)} onSelectChannel={onSelectChannel} />);
    await waitFor(() => expect(screen.getByTestId('osd-audio-button')).toBeEnabled());
    await waitFor(() => expect(screen.getByTestId('osd-channel-next')).toBeEnabled());
    fireEvent.click(screen.getByTestId('osd-audio-button'));
    fireEvent.keyDown(window, { key: 'ArrowDown' });
    expect(onSelectChannel).not.toHaveBeenCalled();
  });

  it('the video shrinks beside the panel instead of hiding', () => {
    expect(surfaceInsets({ osdVisible: true, nextCardVisible: false, panelOpen: true }).right).toBe(
      SIDE_PANEL_WIDTH,
    );
  });

  it('movies get Info but no channel buttons', () => {
    render(<VideoPlayer source={{ ...live(1), type: 'movie' }} />);
    expect(screen.queryByTestId('osd-channels')).not.toBeInTheDocument();
    expect(screen.getByTestId('osd-info')).toBeInTheDocument();
  });
});

describe('a cut reported by mpv', () => {
  it('shows Reconectando and hides the video when a live channel ends', async () => {
    mocks.player.getStatus.mockResolvedValue({
      data: { currentTime: 40, duration: 0, buffered: 0, fullscreen: false, ended: 'eof', stalled: false },
    } as never);
    // The first reconnect is immediate: keep it pending to see the message.
    const onReopen = vi.fn(() => new Promise<boolean>(() => undefined));
    render(<VideoPlayer source={live(12)} onReopen={onReopen} />);
    await waitFor(() => expect(screen.getByTestId('recovery-reconnecting')).toHaveTextContent('intento 1 de 3'));
    await waitFor(() =>
      expect(mocks.player.setSurface).toHaveBeenLastCalledWith(expect.objectContaining({ visible: false })),
    );
  });
});

describe('Info', () => {
  it('shows connection values read from mpv', async () => {
    render(<VideoPlayer source={{ ...live(1), type: 'movie' }} />);
    fireEvent.click(screen.getByTestId('osd-info'));
    await waitFor(() => expect(screen.getByTestId('info-panel')).toHaveTextContent('10.0 Mbps'));
    expect(screen.getByTestId('info-panel')).toHaveTextContent('1920×1080');
  });

  it('shows dashes before the first reading', () => {
    expect(formatStats(null)[0]).toEqual(['Velocidad de descarga', '—']);
  });
});

describe('remembered languages', () => {
  it('stores the language of the chosen tracks and "off" for no subtitles', () => {
    rememberAudioTrack(2, [{ id: 2, name: 'Español', lang: 'spa' }]);
    rememberSubtitleTrack(-1, []);
    expect(readTrackLanguages()).toEqual({ audioLang: 'spa', subtitleLang: 'off' });
  });

  it('ignores tracks without a language and invalid stored values', () => {
    rememberAudioTrack(1, [{ id: 1, name: 'Main' }]);
    window.localStorage.setItem('lux.player.subtitleLang', 'es,--ytdl');
    expect(readTrackLanguages()).toEqual({});
  });

  it('remembers the audio picked in the player', async () => {
    mocks.player.state.audio = [
      { id: 1, name: 'English', lang: 'eng', selected: true },
      { id: 2, name: 'Español', lang: 'spa' },
    ];
    render(<VideoPlayer source={{ ...live(1), type: 'movie' }} />);
    await waitFor(() => expect(screen.getByTestId('osd-audio-button')).toBeEnabled());
    fireEvent.click(screen.getByTestId('osd-audio-button'));
    fireEvent.click(await screen.findByText('[spa] Español'));
    await waitFor(() => expect(readTrackLanguages().audioLang).toBe('spa'));
  });
});
