import { createNativeLibmpvBinding, type LibmpvBinding } from './libmpv-binding.js';
import {
  libmpvAspectProperties,
  libmpvSid,
  mapLibmpvTracks,
  type AspectMode,
  type PlayerTrack,
  type SurfaceRect,
} from '../../shared/player-chrome.js';

export type { LibmpvBinding, PlayerTrack };

export type LibmpvPlaybackProfile = 'live' | 'vod';

export type LibmpvPlayRequest = {
  url: string;
  httpHeaders: Record<string, string>;
  nativeWindowHandle?: Buffer;
  profile?: LibmpvPlaybackProfile;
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
  getStatus(): { currentTime: number; duration: number; buffered: number };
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

export function libmpvPlaybackOptions(
  profile: LibmpvPlaybackProfile,
): Record<string, string | number> {
  const network = {
    cache: 'yes' as const,
    'cache-secs': 20,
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

export function createLibmpvEngine(binding: LibmpvBinding = createNativeLibmpvBinding()): LibmpvEngine {
  let loaded = false;

  return {
    async play(request: LibmpvPlayRequest): Promise<LibmpvPlayResult> {
      loaded = binding.loadLibrary();
      if (!loaded) {
        return {
          ok: false,
          error: { code: 'INTERNAL', details: { kind: 'libmpv-load-failed' } },
        };
      }
      binding.setOptions?.(libmpvPlaybackOptions(request.profile ?? 'vod'));
      const opened = await Promise.resolve(
        binding.play(request.url, request.httpHeaders, request.nativeWindowHandle),
      );
      if (opened === false) {
        return {
          ok: false,
          error: { code: 'INTERNAL', details: { kind: 'libmpv-open-failed' } },
        };
      }
      return { ok: true, engine: 'libmpv' };
    },
    async stop(): Promise<void> {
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
      return {
        currentTime: Number(binding.getProperty?.('time-pos') ?? 0),
        duration: Number(binding.getProperty?.('duration') ?? 0),
        buffered: Number(binding.getProperty?.('demuxer-cache-time') ?? 0),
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
