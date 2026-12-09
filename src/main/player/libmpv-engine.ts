import { createNativeLibmpvBinding, type LibmpvBinding } from './libmpv-binding.js';
import {
  libmpvAspectProperties,
  libmpvLanguageOptions,
  libmpvSid,
  mapLibmpvTracks,
  type AspectMode,
  type PlayerStats,
  type PlayerStatus,
  type PlayerTrack,
  type SurfaceRect,
  type TrackLanguages,
} from '../../shared/player-chrome.js';
import { createStallTracker, playbackEndFrom } from './playback-health.js';

export type { LibmpvBinding, PlayerTrack };

export type LibmpvPlaybackProfile = 'live' | 'vod';

export type LibmpvPlayRequest = {
  url: string;
  httpHeaders: Record<string, string>;
  nativeWindowHandle?: Buffer;
  profile?: LibmpvPlaybackProfile;
  languages?: TrackLanguages;
  /** Gives up sooner than usual if the address has not opened. */
  openTimeoutSec?: number;
};

export type LibmpvPlayResult =
  | { ok: true; engine: 'libmpv' }
  | { ok: false; error: { code: 'INTERNAL'; details: { kind: 'libmpv-load-failed' | 'libmpv-open-failed' } } };

export type LibmpvEngine = {
  play(request: LibmpvPlayRequest): Promise<LibmpvPlayResult>;
  stop(): Promise<void>;
  setPaused(paused: boolean): void;
  getTracks(): { audio: PlayerTrack[]; subtitles: PlayerTrack[] };
  /** The four below return `false` when mpv rejects the change. */
  setAudioTrack(aid: number): boolean;
  setSubtitleTrack(sid: number): boolean;
  addSubtitle(path: string): boolean;
  setAspect(mode: AspectMode): boolean;
  seek(time: number): void;
  getStatus(): Omit<PlayerStatus, 'fullscreen'>;
  getStats(): PlayerStats;
  setSurface(rect: SurfaceRect): void;
  /** For the playback log. Raw text: redact before writing it anywhere. */
  readLog(): string[];
  sample(): Record<string, string>;
};

/** What tells a network stall from a decoder or video output problem. */
const STATUS_PROPERTIES = [
  'time-pos',
  'pause',
  'paused-for-cache',
  'core-idle',
  'demuxer-cache-duration',
  'cache-speed',
  'file-format',
  'video-format',
  'audio-codec-name',
  'hwdec-current',
  'current-vo',
  'decoder-frame-drop-count',
  'frame-drop-count',
  'avsync',
] as const;

/**
 * Read-ahead per profile on this platform (desktop). mpv stops at whichever
 * limit comes first, so 4K gets less time and the memory stays bounded. Other
 * platforms set their own values. Live only holds what was already broadcast.
 */
export const PLAYBACK_BUFFER: Record<LibmpvPlaybackProfile, { seconds: number; maxBytes: string }> = {
  live: { seconds: 20, maxBytes: '150MiB' },
  vod: { seconds: 120, maxBytes: '300MiB' },
};

export function libmpvPlaybackOptions(
  profile: LibmpvPlaybackProfile,
): Record<string, string | number> {
  const buffer = PLAYBACK_BUFFER[profile];
  const network = {
    cache: 'yes' as const,
    'cache-secs': buffer.seconds,
    // Set every time: mpv keeps options from one file to the next.
    'demuxer-max-bytes': buffer.maxBytes,
    reconnect: 'yes' as const,
    hwdec: 'auto-safe',
    'network-timeout': 30,
    'stream-lavf-o': 'reconnect=1,reconnect_streamed=1,reconnect_delay_max=5',
  };
  if (profile === 'live') {
    return {
      ...network,
      'hls-bitrate': 'max',
    };
  }
  return network;
}

function numberOrNull(value: string | number | undefined): number | null {
  if (value === undefined || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function textOrNull(value: string | number | undefined): string | null {
  return value === undefined || value === '' ? null : String(value);
}

export function createLibmpvEngine(
  binding: LibmpvBinding = createNativeLibmpvBinding(),
  now: () => number = Date.now,
): LibmpvEngine {
  let loaded = false;
  /** True from a successful open until the next play or stop. */
  let opened = false;
  const stall = createStallTracker(now);
  const read = (name: string) => binding.getProperty?.(name);

  return {
    async play(request: LibmpvPlayRequest): Promise<LibmpvPlayResult> {
      loaded = binding.loadLibrary();
      if (!loaded) {
        return {
          ok: false,
          error: { code: 'INTERNAL', details: { kind: 'libmpv-load-failed' } },
        };
      }
      opened = false;
      stall.reset();
      binding.setOptions?.({
        ...libmpvPlaybackOptions(request.profile ?? 'vod'),
        ...libmpvLanguageOptions(request.languages ?? {}),
      });
      const { url, httpHeaders, nativeWindowHandle, openTimeoutSec } = request;
      const result = await Promise.resolve(
        openTimeoutSec
          ? binding.play(url, httpHeaders, nativeWindowHandle, openTimeoutSec)
          : binding.play(url, httpHeaders, nativeWindowHandle),
      );
      if (result === false) {
        return {
          ok: false,
          error: { code: 'INTERNAL', details: { kind: 'libmpv-open-failed' } },
        };
      }
      opened = true;
      return { ok: true, engine: 'libmpv' };
    },
    async stop(): Promise<void> {
      opened = false;
      stall.reset();
      if (!loaded) return;
      binding.stop();
    },
    setPaused(paused: boolean): void {
      if (!loaded) return;
      binding.setProperty?.('pause', paused ? 'yes' : 'no');
    },
    getTracks() {
      const list = binding.getTrackList?.() ?? [];
      return {
        audio: mapLibmpvTracks(list, 'audio'),
        subtitles: mapLibmpvTracks(list, 'sub'),
      };
    },
    setAudioTrack(aid: number): boolean {
      return binding.setProperty?.('aid', aid) !== false;
    },
    setSubtitleTrack(sid: number): boolean {
      return binding.setProperty?.('sid', libmpvSid(sid)) !== false;
    },
    addSubtitle(path: string): boolean {
      return binding.command?.(['sub-add', path]) !== false;
    },
    setAspect(mode: AspectMode): boolean {
      const results = libmpvAspectProperties(mode).map(([name, value]) =>
        binding.setProperty?.(name, value),
      );
      return results.every((result) => result !== false);
    },
    seek(time: number): void {
      binding.command?.(['seek', time, 'absolute']);
    },
    getStatus() {
      const ended = opened ? playbackEndFrom(binding.getEndFile?.()) : null;
      const stalled =
        opened && ended === null
          ? stall.update({
              pause: read('pause'),
              pausedForCache: read('paused-for-cache'),
              coreIdle: read('core-idle'),
            })
          : false;
      return {
        currentTime: Number(read('time-pos') ?? 0),
        duration: Number(read('duration') ?? 0),
        buffered: Number(read('demuxer-cache-time') ?? 0),
        ended,
        stalled,
      };
    },
    getStats(): PlayerStats {
      return {
        downloadBytesPerSecond: numberOrNull(read('cache-speed')),
        bufferedSeconds: numberOrNull(read('demuxer-cache-duration')),
        width: numberOrNull(read('width')),
        height: numberOrNull(read('height')),
        videoCodec: textOrNull(read('video-format')),
        hardwareDecoding: textOrNull(read('hwdec-current')),
        droppedFrames: numberOrNull(read('frame-drop-count')),
        container: textOrNull(read('file-format')),
      };
    },
    setSurface(rect: SurfaceRect): void {
      binding.setSurface?.(rect);
    },
    readLog(): string[] {
      return binding.drainLog?.() ?? [];
    },
    sample(): Record<string, string> {
      const status: Record<string, string> = {};
      for (const name of STATUS_PROPERTIES) {
        const value = binding.getProperty?.(name);
        if (value !== undefined) status[name] = String(value);
      }
      return status;
    },
  };
}
