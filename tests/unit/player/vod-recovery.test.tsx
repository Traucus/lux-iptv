// @vitest-environment happy-dom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, renderHook, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import {
  usePlaybackRecovery,
  type PlaybackHealth,
} from '../../../src/renderer/components/organisms/video-player/use-playback-recovery';
import { VideoPlayer } from '../../../src/renderer/components/organisms/VideoPlayer';

void React;

const at = (currentTime: number): PlaybackHealth => ({ ended: null, stalled: false, currentTime, duration: 5400 });
const failed: PlaybackHealth = { ended: 'error', stalled: false, currentTime: 0, duration: 0 };
const eof: PlaybackHealth = { ended: 'eof', stalled: false, currentTime: 0, duration: 0 };

async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

function movie(onReopen = vi.fn().mockResolvedValue(true)) {
  const onSeek = vi.fn();
  const onFinished = vi.fn();
  const hook = renderHook(() => usePlaybackRecovery({ sourceType: 'movie', onReopen, onSeek, onFinished }));
  const report = (health: PlaybackHealth) => act(() => hook.result.current.report(health));
  return { ...hook, onReopen, onSeek, onFinished, report };
}

describe('movie and episode recovery', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('reopens a cut movie by itself where it was', async () => {
    const player = movie();
    player.report(at(2400));
    player.report(failed);
    await advance(0);
    expect(player.onReopen).toHaveBeenCalledTimes(1);
    expect(player.onSeek).toHaveBeenCalledWith(2400);
    expect(player.result.current.recovery).toEqual({ phase: 'idle' });
  });

  it('treats an end far from the real end as a cut', async () => {
    const player = movie();
    player.report(at(2400));
    player.report(eof);
    await advance(0);
    expect(player.onFinished).not.toHaveBeenCalled();
    expect(player.onSeek).toHaveBeenCalledWith(2400);
  });

  it('leaves the player at the real end, also after the person jumped there', () => {
    const player = movie();
    player.report(at(100));
    act(() => player.result.current.noteSeek(5399));
    player.report(eof);
    expect(player.onFinished).toHaveBeenCalledTimes(1);
    expect(player.onReopen).not.toHaveBeenCalled();
  });

  it('stops after three reopens of something that fails again at once', async () => {
    const player = movie();
    for (let i = 0; i < 6; i++) {
      player.report(failed);
      await advance(10_000);
    }
    expect(player.onReopen).toHaveBeenCalledTimes(3);
    expect(player.result.current.recovery).toEqual({ phase: 'cut' });
  });

  it('starts a new count after playback held for a while', async () => {
    const player = movie();
    player.report(failed);
    await advance(40_000);
    player.report(failed);
    await advance(0);
    expect(player.onReopen).toHaveBeenCalledTimes(2);
  });

  it('retries a failed open and gives back the message only after three', async () => {
    const player = movie(vi.fn().mockResolvedValue(false));
    let opened: boolean | undefined;
    act(() => void player.result.current.retryOpen().then((ok) => (opened = ok)));
    expect(player.result.current.recovery).toEqual({ phase: 'reconnecting', attempt: 1, total: 3 });
    await advance(12_000);
    expect(player.onReopen).toHaveBeenCalledTimes(3);
    expect(opened).toBe(false);
    expect(player.result.current.recovery).toEqual({ phase: 'idle' });
  });

  it('shows the reconnect screen for a failed open and reports when it opens', async () => {
    const onReopen = vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true);
    const onOpened = vi.fn();
    render(
      <VideoPlayer
        source={{ url: '', mediaFormat: 'unknown', type: 'episode', engine: 'libmpv', id: 86 }}
        diagnosis={{ kind: 'libmpv-open-failed' }}
        onReopen={onReopen}
        onOpened={onOpened}
      />,
    );
    await advance(0);
    expect(screen.getByTestId('recovery-reconnecting')).toBeInTheDocument();
    expect(screen.queryByTestId('libmpv-diagnosis')).not.toBeInTheDocument();
    await advance(4000);
    expect(onOpened).toHaveBeenCalledTimes(1);
  });

  it('does not retry a missing library', async () => {
    const onReopen = vi.fn();
    render(
      <VideoPlayer
        source={{ url: '', mediaFormat: 'unknown', type: 'movie', engine: 'libmpv', id: 1 }}
        diagnosis={{ kind: 'libmpv-load-failed' }}
        onReopen={onReopen}
        onOpened={vi.fn()}
      />,
    );
    await advance(20_000);
    expect(onReopen).not.toHaveBeenCalled();
  });
});
