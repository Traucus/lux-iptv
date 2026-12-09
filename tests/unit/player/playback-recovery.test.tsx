// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import {
  RECONNECT_DELAYS_MS,
  usePlaybackRecovery,
} from '../../../src/renderer/components/organisms/video-player/use-playback-recovery';

const playing = { ended: null, stalled: false, currentTime: 42 } as const;

async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

describe('usePlaybackRecovery', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('reconnects a live channel that ended and goes back to normal when it plays', async () => {
    const onReopen = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const { result } = renderHook(() => usePlaybackRecovery({ sourceType: 'live', onReopen }));

    act(() => result.current.report({ ended: 'eof', stalled: false, currentTime: 40 }));
    expect(result.current.recovery).toEqual({ phase: 'reconnecting', attempt: 1, total: 3 });
    expect(onReopen).not.toHaveBeenCalled();

    await advance(RECONNECT_DELAYS_MS[0]);
    expect(onReopen).toHaveBeenCalledTimes(1);
    expect(result.current.recovery).toEqual({ phase: 'reconnecting', attempt: 2, total: 3 });

    await advance(RECONNECT_DELAYS_MS[1]);
    expect(onReopen).toHaveBeenCalledTimes(2);
    expect(result.current.recovery).toEqual({ phase: 'idle' });
  });

  it('gives up after three failed reconnects and does not try again by itself', async () => {
    const onReopen = vi.fn().mockResolvedValue(false);
    const { result } = renderHook(() => usePlaybackRecovery({ sourceType: 'live', onReopen }));

    act(() => result.current.report({ ended: null, stalled: true, currentTime: 40 }));
    await advance(RECONNECT_DELAYS_MS.reduce((sum, ms) => sum + ms, 0));
    expect(onReopen).toHaveBeenCalledTimes(3);
    expect(result.current.recovery).toEqual({ phase: 'lost' });

    act(() => result.current.report({ ended: 'eof', stalled: false, currentTime: 40 }));
    await advance(60_000);
    expect(onReopen).toHaveBeenCalledTimes(3);
  });

  it('Retry after a lost signal runs the reconnect again', async () => {
    const onReopen = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(false).mockResolvedValueOnce(false).mockResolvedValue(true);
    const { result } = renderHook(() => usePlaybackRecovery({ sourceType: 'live', onReopen }));
    act(() => result.current.report({ ended: 'error', stalled: false, currentTime: 1 }));
    await advance(20_000);
    expect(result.current.recovery.phase).toBe('lost');

    act(() => void result.current.retry());
    await advance(RECONNECT_DELAYS_MS[0]);
    expect(result.current.recovery).toEqual({ phase: 'idle' });
  });

  it('waits before the first reconnect when it is cut again right after recovering', async () => {
    const onReopen = vi.fn().mockResolvedValue(true);
    const { result } = renderHook(() => usePlaybackRecovery({ sourceType: 'live', onReopen }));
    const cut = () => act(() => result.current.report({ ended: 'eof', stalled: false, currentTime: 1 }));
    cut();
    await advance(0);
    expect(onReopen).toHaveBeenCalledTimes(1);

    await advance(3000);
    cut();
    await advance(1999);
    expect(onReopen).toHaveBeenCalledTimes(1);
    await advance(1);
    expect(onReopen).toHaveBeenCalledTimes(2);
  });

  it('recovers a requested reopen that fails, but not after the person left', async () => {
    const onReopen = vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true);
    const mounted = renderHook(() => usePlaybackRecovery({ sourceType: 'live', onReopen }));
    await act(async () => {
      await mounted.result.current.reopenOrRecover();
    });
    await advance(0);
    expect(onReopen).toHaveBeenCalledTimes(2);

    let finish: (ok: boolean) => void = () => undefined;
    const pending = vi.fn(() => new Promise<boolean>((resolve) => (finish = resolve)));
    const left = renderHook(() => usePlaybackRecovery({ sourceType: 'live', onReopen: pending }));
    const asked = left.result.current.reopenOrRecover();
    left.unmount();
    finish(false);
    await asked;
    await advance(60_000);
    expect(pending).toHaveBeenCalledTimes(1);
  });

  it('leaves the player when a movie reaches its end', () => {
    const onFinished = vi.fn();
    const onReopen = vi.fn();
    const { result } = renderHook(() => usePlaybackRecovery({ sourceType: 'movie', onReopen, onFinished }));
    act(() => result.current.report({ ended: 'eof', stalled: false, currentTime: 5400 }));
    expect(onFinished).toHaveBeenCalledTimes(1);
    expect(onReopen).not.toHaveBeenCalled();
  });

  it('offers Retry after a movie does not come back, resuming at the last known position', async () => {
    const onReopen = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(false).mockResolvedValueOnce(false).mockResolvedValue(true);
    const onSeek = vi.fn();
    const { result } = renderHook(() => usePlaybackRecovery({ sourceType: 'movie', onReopen, onSeek }));
    act(() => result.current.report(playing));
    act(() => result.current.report({ ended: 'error', stalled: false, currentTime: 0, duration: 0 }));
    await advance(20_000);
    expect(result.current.recovery).toEqual({ phase: 'cut' });

    act(() => void result.current.retry());
    await advance(0);
    expect(onSeek).toHaveBeenCalledWith(42);
    expect(result.current.recovery).toEqual({ phase: 'idle' });
  });

  it('keeps one reconnect while the status poll keeps saying "ended"', async () => {
    const onReopen = vi.fn().mockResolvedValue(false);
    const { result } = renderHook(() => usePlaybackRecovery({ sourceType: 'live', onReopen }));
    for (let i = 0; i < 20; i++) {
      act(() => result.current.report({ ended: 'error', stalled: false, currentTime: 1 }));
      await advance(1000);
    }
    expect(onReopen).toHaveBeenCalledTimes(3);
  });

  it('ignores a status sent before a successful reopen and marks playback as running', async () => {
    const onReopen = vi.fn().mockResolvedValue(true);
    const onRecovered = vi.fn();
    const { result } = renderHook(() => usePlaybackRecovery({ sourceType: 'live', onReopen, onRecovered }));
    act(() => result.current.report({ ended: 'eof', stalled: false, currentTime: 1 }));
    await advance(RECONNECT_DELAYS_MS[0]);
    expect(onRecovered).toHaveBeenCalledTimes(1);
    act(() => result.current.report({ ended: 'eof', stalled: false, currentTime: 1 }));
    expect(result.current.recovery).toEqual({ phase: 'idle' });
    await advance(10_000);
    expect(onReopen).toHaveBeenCalledTimes(1);
  });

  it('a new channel cancels the reconnect of the previous one', async () => {
    const first = vi.fn().mockResolvedValue(false);
    const second = vi.fn().mockResolvedValue(true);
    const { result, rerender } = renderHook(({ onReopen }) => usePlaybackRecovery({ sourceType: 'live', onReopen }), {
      initialProps: { onReopen: first },
    });
    act(() => result.current.report({ ended: 'eof', stalled: false, currentTime: 1 }));
    rerender({ onReopen: second });
    expect(result.current.recovery).toEqual({ phase: 'idle' });
    await advance(20_000);
    expect(first).not.toHaveBeenCalled();
  });

  it('stops a reconnect when the person leaves', async () => {
    const onReopen = vi.fn().mockResolvedValue(false);
    const { result, unmount } = renderHook(() => usePlaybackRecovery({ sourceType: 'live', onReopen }));
    act(() => result.current.report({ ended: 'eof', stalled: false, currentTime: 1 }));
    unmount();
    await advance(20_000);
    expect(onReopen).not.toHaveBeenCalled();
  });
});
