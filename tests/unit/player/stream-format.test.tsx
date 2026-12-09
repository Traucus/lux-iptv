// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  HLS_MEMORY_MS,
  playContent,
  readFormatChoice,
  saveFormatChoice,
} from '../../../src/renderer/components/organisms/video-player/stream-format';
import { FormatSetting } from '../../../src/renderer/components/organisms/video-player/format-setting';
import { formatStats } from '../../../src/renderer/components/organisms/video-player/side-panel';

void React;

const play = vi.fn();

function opensWith(streamFormat: 'ts' | 'hls') {
  play.mockResolvedValue({ data: { engine: 'libmpv', streamFormat } });
}

beforeEach(() => {
  window.localStorage.clear();
  play.mockReset();
  (window as unknown as { luxAPI: unknown }).luxAPI = { player: { play } };
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('playContent', () => {
  it('sends nothing extra the first time and then repeats what worked', async () => {
    opensWith('hls');
    await playContent('live', 9);
    expect(play).toHaveBeenLastCalledWith({ type: 'live', id: 9 });
    await playContent('live', 9);
    expect(play).toHaveBeenLastCalledWith({ type: 'live', id: 9, workedFormat: 'hls' });
    await playContent('live', 10);
    expect(play).toHaveBeenLastCalledWith({ type: 'live', id: 10 });
  });

  it('forgets that HLS worked after a day, so MPEG-TS gets another chance', async () => {
    vi.useFakeTimers();
    opensWith('hls');
    await playContent('live', 9);
    vi.advanceTimersByTime(HLS_MEMORY_MS + 1);
    await playContent('live', 9);
    expect(play).toHaveBeenLastCalledWith({ type: 'live', id: 9 });
  });

  it('sends the choice of the person and does not learn from it', async () => {
    saveFormatChoice('hls');
    opensWith('hls');
    await playContent('live', 9);
    expect(play).toHaveBeenLastCalledWith({ type: 'live', id: 9, streamFormat: 'hls' });
    saveFormatChoice('auto');
    await playContent('live', 9);
    expect(play).toHaveBeenLastCalledWith({ type: 'live', id: 9 });
  });

  it('reopens a cut channel in the format it was playing, even past the memory', async () => {
    vi.useFakeTimers();
    saveFormatChoice('auto');
    opensWith('hls');
    await playContent('live', 20);
    vi.advanceTimersByTime(HLS_MEMORY_MS + 1);
    await playContent('live', 20, true);
    expect(play).toHaveBeenLastCalledWith({ type: 'live', id: 20, streamFormat: 'hls' });
    // The reopen tried nothing else: entering the channel tries MPEG-TS again.
    await playContent('live', 20);
    expect(play).toHaveBeenLastCalledWith({ type: 'live', id: 20 });
  });

  it('applies a new choice to the channel on screen', async () => {
    saveFormatChoice('auto');
    opensWith('ts');
    await playContent('live', 21);
    saveFormatChoice('hls');
    await playContent('live', 21, true);
    expect(play).toHaveBeenLastCalledWith({ type: 'live', id: 21, streamFormat: 'hls' });
  });

  it('leaves movies alone and survives damaged storage', async () => {
    window.localStorage.setItem('lux.player.workedFormat', '{not json');
    window.localStorage.setItem('lux.player.streamFormat', 'avi');
    saveFormatChoice(readFormatChoice());
    opensWith('ts');
    await playContent('movie', 3);
    expect(play).toHaveBeenLastCalledWith({ type: 'movie', id: 3 });
    await playContent('live', 3);
    expect(play).toHaveBeenLastCalledWith({ type: 'live', id: 3 });
  });
});

describe('FormatSetting', () => {
  it('stores the choice and reopens the channel', async () => {
    const onReopen = vi.fn().mockResolvedValue(true);
    render(<FormatSetting onReopen={onReopen} />);
    const select = screen.getByTestId('format-select') as HTMLSelectElement;
    expect(select.value).toBe('auto');
    fireEvent.change(select, { target: { value: 'ts' } });
    expect(readFormatChoice()).toBe('ts');
    await waitFor(() => expect(onReopen).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('says so when the channel does not reopen', async () => {
    render(<FormatSetting onReopen={vi.fn().mockResolvedValue(false)} />);
    fireEvent.change(screen.getByTestId('format-select'), { target: { value: 'hls' } });
    expect((await screen.findByRole('alert')).textContent).toBe('No se pudo abrir el canal');
  });
});

describe('Info format row', () => {
  it.each([
    ['mpegts', 'MPEG-TS'],
    ['hls', 'HLS'],
    [null, '—'],
  ])('shows %s as %s', (container, label) => {
    const rows = formatStats({
      downloadBytesPerSecond: null,
      bufferedSeconds: null,
      width: null,
      height: null,
      videoCodec: null,
      hardwareDecoding: null,
      droppedFrames: null,
      container,
    });
    expect(Object.fromEntries(rows)['Formato']).toBe(label);
  });
});
