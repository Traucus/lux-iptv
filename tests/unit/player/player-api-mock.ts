/** Player bridge double that behaves like mpv: selections change the track list. */
import { vi } from 'vitest';

type Track = { id: number; name: string; lang?: string; selected?: boolean };

export function createPlayerApiMock() {
  const state = {
    audio: [
      { id: 1, name: 'English', selected: true },
      { id: 2, name: 'Spanish' },
    ] as Track[],
    subtitles: [{ id: 1, name: 'Forced' }] as Track[],
    fullscreen: false,
  };
  const select = (tracks: Track[], id: number): Track[] =>
    tracks.map(({ selected: _previous, ...track }) =>
      track.id === id ? { ...track, selected: true } : track,
    );
  return {
    state,
    stop: vi.fn(async () => ({ data: { stopped: true as const } })),
    setSurface: vi.fn(async (_rect: unknown) => ({ data: true as const })),
    getTracks: vi.fn(async () => ({
      data: { audio: [...state.audio], subtitles: [...state.subtitles] },
    })),
    setAudioTrack: vi.fn(async ({ aid }: { aid: number }) => {
      state.audio = select(state.audio, aid);
      return { data: true as const };
    }),
    setSubtitleTrack: vi.fn(async ({ sid }: { sid: number }) => {
      state.subtitles = select(state.subtitles, sid);
      return { data: true as const };
    }),
    setAspect: vi.fn(async (_input: { mode: string }) => ({ data: true as const })),
    pickSubtitle: vi.fn(async (): Promise<unknown> => {
      state.subtitles = [...state.subtitles, { id: 2, name: 'subtítulo.srt', selected: true }];
      return { data: { name: 'subtítulo.srt' } };
    }),
    seek: vi.fn(async () => ({ data: true as const })),
    getStatus: vi.fn(async () => ({
      data: { currentTime: 50, duration: 100, buffered: 60, fullscreen: state.fullscreen },
    })),
    getNextEpisode: vi.fn(async (): Promise<unknown> => ({ data: null })),
    setFullScreen: vi.fn(async ({ fullscreen }: { fullscreen: boolean }) => {
      state.fullscreen = fullscreen;
      return { data: { fullscreen } };
    }),
    setPaused: vi.fn(async () => ({ data: { paused: true } })),
  };
}

/**
 * happy-dom has no layout. Gives the surface element the box its inline insets
 * describe inside a window of the given CSS size.
 */
export function stubSurfaceLayout({ width, height, scale }: { width: number; height: number; scale: number }) {
  const original = HTMLElement.prototype.getBoundingClientRect;
  const originalScale = window.devicePixelRatio;
  Object.defineProperty(window, 'devicePixelRatio', { value: scale, configurable: true });
  HTMLElement.prototype.getBoundingClientRect = function box(this: HTMLElement) {
    const top = parseFloat(this.style.top || '0');
    const right = width - parseFloat(this.style.right || '0');
    const bottom = height - parseFloat(this.style.bottom || '0');
    return { left: 0, top, right, bottom, width: right, height: bottom - top, x: 0, y: top } as DOMRect;
  };
  return () => {
    HTMLElement.prototype.getBoundingClientRect = original;
    Object.defineProperty(window, 'devicePixelRatio', { value: originalScale, configurable: true });
  };
}
