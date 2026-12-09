// @vitest-environment happy-dom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import { VideoPlayer } from '../../../src/renderer/components/organisms/VideoPlayer';

const status = (over: Record<string, unknown>) => ({
  data: { currentTime: 2400, duration: 5400, buffered: 0, ended: null, stalled: false, ...over },
});

void React;

describe('saved resume position', () => {
  const getStatus = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers();
    window.luxAPI = {
      player: {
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

  it('is not overwritten with zero after a cut', async () => {
    getStatus.mockResolvedValue(status({}));
    const onTimeUpdate = vi.fn();
    render(
      <VideoPlayer
        source={{ url: '', mediaFormat: 'unknown', type: 'movie', engine: 'libmpv', id: 1 }}
        onTimeUpdate={onTimeUpdate}
        onReopen={vi.fn().mockResolvedValue(false)}
      />,
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    getStatus.mockResolvedValue(status({ currentTime: 0, duration: 0, ended: 'error' }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(20_000);
    });
    expect(onTimeUpdate).toHaveBeenCalled();
    expect(onTimeUpdate.mock.calls.every(([pos]) => pos === 2400)).toBe(true);
  });
});
