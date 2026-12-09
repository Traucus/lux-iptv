// @vitest-environment happy-dom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, renderHook } from '@testing-library/react';
import { VideoPlayer } from '../../../src/renderer/components/organisms/VideoPlayer';
import { useReopen } from '../../../src/renderer/components/organisms/video-player/use-reopen';
import { usePlaybackRecovery } from '../../../src/renderer/components/organisms/video-player/use-playback-recovery';

void React;

const source = { url: '', mediaFormat: 'unknown' as const, type: 'episode' as const, engine: 'libmpv' as const, id: 86 };
const seek = vi.fn().mockResolvedValue({ data: null });
const setPaused = vi.fn().mockResolvedValue({ data: null });
const play = vi.fn().mockResolvedValue({ data: { engine: 'libmpv' } });
const getStatus = vi.fn();

async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

const status = (over: Record<string, unknown>) => ({
  data: { currentTime: 1, duration: 3000, buffered: 0, ended: null, stalled: false, ...over },
});

describe('recovery of movies and episodes, review cases', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    window.luxAPI = {
      player: {
        play,
        seek,
        setPaused,
        getStatus,
        getTracks: vi.fn().mockResolvedValue({ data: { audio: [], subtitles: [] } }),
        setSurface: vi.fn().mockResolvedValue({ data: null }),
      },
    } as unknown as typeof window.luxAPI;
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('keeps a Resume chosen while the episode is being reopened', async () => {
    getStatus.mockResolvedValue(status({ currentTime: 0, duration: 0, ended: 'error' }));
    let finish: (ok: boolean) => void = () => undefined;
    const onReopen = vi.fn(() => new Promise<boolean>((resolve) => (finish = resolve)));
    const view = render(<VideoPlayer source={source} onReopen={onReopen} />);
    await advance(10);
    view.rerender(<VideoPlayer source={source} onReopen={onReopen} resumeAt={{ time: 2400 }} />);
    seek.mockClear();
    getStatus.mockResolvedValue(status({}));
    await act(async () => finish(true));
    expect(seek).toHaveBeenCalledWith({ time: 2400 });
    // A reopen must not come back paused.
    expect(setPaused).toHaveBeenCalledWith({ paused: false });
  });

  it('does not save the position read before the seek after a reopen', async () => {
    getStatus.mockResolvedValue(status({ currentTime: 2400 }));
    const onTimeUpdate = vi.fn();
    const onReopen = vi.fn().mockResolvedValue(true);
    render(<VideoPlayer source={source} onReopen={onReopen} onTimeUpdate={onTimeUpdate} />);
    await advance(1000);
    getStatus.mockResolvedValue(status({ currentTime: 0, duration: 0, ended: 'error' }));
    await advance(1000);
    getStatus.mockResolvedValue(status({ currentTime: 0.3 }));
    await advance(2000);
    expect(onReopen).toHaveBeenCalled();
    expect(onTimeUpdate.mock.calls.every(([pos]) => pos === 2400)).toBe(true);
  });

  it('runs one set of attempts even if Retry is pressed twice', async () => {
    const onReopen = vi.fn().mockResolvedValue(false);
    const { result } = renderHook(() => usePlaybackRecovery({ sourceType: 'movie', onReopen }));
    act(() => {
      void result.current.retry();
      void result.current.retry();
    });
    await advance(20_000);
    expect(onReopen).toHaveBeenCalledTimes(3);
  });

  it('does not reopen the previous episode once another one was asked for', async () => {
    const { result, rerender } = renderHook(({ route }) => useReopen(source, route), {
      initialProps: { route: 'episode:86' },
    });
    const first = result.current;
    rerender({ route: 'episode:87' });
    // A new identity abandons the attempts that were waiting.
    expect(result.current).not.toBe(first);
    await expect(result.current()).resolves.toBe(false);
    await expect(first()).resolves.toBe(false);
    expect(play).not.toHaveBeenCalled();
  });
});
