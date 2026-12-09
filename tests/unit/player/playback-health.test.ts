import { describe, expect, it, vi } from 'vitest';
import {
  createStallTracker,
  playbackEndFrom,
  STALL_AFTER_MS,
} from '../../../src/main/player/playback-health';
import { createLibmpvEngine, type LibmpvBinding } from '../../../src/main/player/libmpv-engine';
import { libmpvLanguageOptions } from '../../../src/shared/player-chrome';
import { PlayerPlayInputSchema } from '../../../src/shared/schemas/player';

describe('playbackEndFrom', () => {
  it('maps mpv reasons: 0 is the end of the file, 4 is an error, others are not an end', () => {
    expect(playbackEndFrom(undefined)).toBeNull();
    expect(playbackEndFrom({ reason: 0, error: 0 })).toBe('eof');
    expect(playbackEndFrom({ reason: 4, error: -13 })).toBe('error');
    expect(playbackEndFrom({ reason: 3, error: 0 })).toBeNull();
  });
});

describe('createStallTracker', () => {
  it('reports a wait only after it lasts 15 s without interruption', () => {
    let now = 0;
    const tracker = createStallTracker(() => now);
    const waiting = { pause: 'no', pausedForCache: 'yes', coreIdle: 'yes' };
    expect(tracker.update(waiting)).toBe(false);
    now = STALL_AFTER_MS - 1;
    expect(tracker.update(waiting)).toBe(false);
    now = STALL_AFTER_MS;
    expect(tracker.update(waiting)).toBe(true);
  });

  it('starts over when data flows again', () => {
    let now = 0;
    const tracker = createStallTracker(() => now);
    tracker.update({ pause: 'no', coreIdle: 'yes' });
    now = 10_000;
    tracker.update({ pause: 'no', coreIdle: 'no', pausedForCache: 'no' });
    now = 20_000;
    expect(tracker.update({ pause: 'no', coreIdle: 'yes' })).toBe(false);
  });

  it('never counts a pause from the person', () => {
    let now = 0;
    const tracker = createStallTracker(() => now);
    tracker.update({ pause: 'yes', coreIdle: 'yes' });
    now = 60_000;
    expect(tracker.update({ pause: 'yes', coreIdle: 'yes' })).toBe(false);
  });
});

function binding(props: Record<string, string>, end?: { reason: number; error: number }): LibmpvBinding {
  return {
    loadLibrary: vi.fn(() => true),
    play: vi.fn(() => true),
    stop: vi.fn(),
    setOptions: vi.fn(),
    getProperty: vi.fn((name: string) => props[name]),
    getEndFile: vi.fn(() => end),
  };
}

describe('engine status after open', () => {
  it('reports the end of a live playlist as eof', async () => {
    const engine = createLibmpvEngine(binding({}, { reason: 0, error: 0 }));
    await engine.play({ url: 'http://x/live.m3u8', httpHeaders: {}, profile: 'live' });
    expect(engine.getStatus()).toMatchObject({ ended: 'eof', stalled: false });
  });

  it('ignores an end-file once the person left the player', async () => {
    const engine = createLibmpvEngine(binding({}, { reason: 0, error: 0 }));
    await engine.play({ url: 'http://x/live.m3u8', httpHeaders: {} });
    await engine.stop();
    expect(engine.getStatus().ended).toBeNull();
  });

  it('reports no end while the open failed', async () => {
    const native = binding({}, { reason: 4, error: -13 });
    native.play = vi.fn(() => false);
    const engine = createLibmpvEngine(native);
    await engine.play({ url: 'http://x/live.m3u8', httpHeaders: {} });
    expect(engine.getStatus().ended).toBeNull();
  });

  it('reports stalled after 15 s waiting for data', async () => {
    let now = 0;
    const props = { pause: 'no', 'paused-for-cache': 'yes', 'core-idle': 'yes' };
    const engine = createLibmpvEngine(binding(props), () => now);
    await engine.play({ url: 'http://x/live.m3u8', httpHeaders: {} });
    expect(engine.getStatus().stalled).toBe(false);
    now = STALL_AFTER_MS;
    expect(engine.getStatus().stalled).toBe(true);
  });

  it('reads Info values from mpv properties without addresses', async () => {
    const props = {
      'cache-speed': '639867',
      'demuxer-cache-duration': '20.0',
      width: '1920',
      height: '1080',
      'video-format': 'h264',
      'hwdec-current': 'd3d11va',
      'frame-drop-count': '0',
      'file-format': 'mpegts',
      path:'http://user:pass@server/live.m3u8',
    };
    const engine = createLibmpvEngine(binding(props));
    const stats = engine.getStats();
    expect(stats).toEqual({
      downloadBytesPerSecond: 639867,
      bufferedSeconds: 20,
      width: 1920,
      height: 1080,
      videoCodec: 'h264',
      hardwareDecoding: 'd3d11va',
      droppedFrames: 0,
      container: 'mpegts',
    });
    expect(JSON.stringify(stats)).not.toContain('pass');
  });

  it('opens with the remembered languages', async () => {
    const native = binding({});
    const engine = createLibmpvEngine(native);
    await engine.play({
      url: 'http://x/movie.mkv',
      httpHeaders: {},
      languages: { audioLang: 'spa', subtitleLang: 'off' },
    });
    expect(native.setOptions).toHaveBeenCalledWith(
      expect.objectContaining({ alang: 'spa', sid: 'no' }),
    );
  });
});

describe('remembered languages', () => {
  it('clears the previous choice when nothing is remembered', () => {
    expect(libmpvLanguageOptions({})).toEqual({ alang: '', sid: 'auto', slang: '' });
    expect(libmpvLanguageOptions({ subtitleLang: 'es' })).toEqual({ alang: '', sid: 'auto', slang: 'es' });
  });

  it('accepts only language codes in player:play', () => {
    expect(PlayerPlayInputSchema.safeParse({ type: 'live', id: 1, audioLang: 'spa' }).success).toBe(true);
    expect(PlayerPlayInputSchema.safeParse({ type: 'live', id: 1, subtitleLang: 'off' }).success).toBe(true);
    expect(PlayerPlayInputSchema.safeParse({ type: 'live', id: 1, audioLang: 'es,--ytdl' }).success).toBe(false);
  });
});
