export type PlayerTrack = { id: number; name: string; lang?: string; selected?: boolean };

export type LibmpvTrackListEntry = {
  id: number;
  type: string;
  title?: string;
  lang?: string;
  selected?: boolean;
};

export const SUBTITLE_OFF_SID = -1;

export function mapLibmpvTracks(
  list: LibmpvTrackListEntry[],
  type: 'audio' | 'sub',
): PlayerTrack[] {
  return list
    .filter((track) => track.type === type)
    .map((track) => ({
      id: track.id,
      name: track.title || track.lang || `${type} ${track.id}`,
      ...(track.lang ? { lang: track.lang } : {}),
      ...(track.selected ? { selected: true } : {}),
    }));
}

export function isExternalSubtitleFile(path: string): boolean {
  return /\.(srt|ass)$/i.test(path);
}

export function libmpvSid(sid: number): number | 'no' {
  return sid < 0 ? 'no' : sid;
}

/** Live streams have no ±10 s: the same rule covers rewind and forward. */
export function isLiveRewindEnabled(type: 'live' | 'movie' | 'episode'): boolean {
  return type !== 'live';
}

export function exclusiveFullscreenPayload(fullscreen: boolean): { fullscreen: boolean } {
  return { fullscreen };
}

export const ASPECT_MODES = ['fit', '16:9', '4:3', 'zoom'] as const;
export type AspectMode = (typeof ASPECT_MODES)[number];

export const ASPECT_OPTIONS: ReadonlyArray<{ mode: AspectMode; label: string }> = [
  { mode: 'fit', label: 'Original' },
  { mode: '16:9', label: '16:9' },
  { mode: '4:3', label: '4:3' },
  { mode: 'zoom', label: 'Zoom' },
];

/** `zoom` keeps the source shape and crops it to fill; the ratios stretch to that shape. */
export function libmpvAspectProperties(mode: AspectMode): Array<[string, string]> {
  const override = mode === '16:9' || mode === '4:3' ? mode : 'no';
  return [
    ['video-aspect-override', override],
    ['panscan', mode === 'zoom' ? '1.0' : '0.0'],
  ];
}

/** Heights of the bands the OSD uses. The video surface leaves them free while it shows. */
export const OSD_HWND_INSET = { top: 88, bottom: 168 } as const;

/** Space the next-episode card needs at the right edge: its width plus both margins. */
export const NEXT_EPISODE_CARD = { width: 320, margin: 24 } as const;

export type Insets = { top: number; right: number; bottom: number };

export function surfaceInsets(state: { osdVisible: boolean; nextCardVisible: boolean }): Insets {
  return {
    top: state.osdVisible ? OSD_HWND_INSET.top : 0,
    right: state.nextCardVisible ? NEXT_EPISODE_CARD.width + 2 * NEXT_EPISODE_CARD.margin : 0,
    bottom: state.osdVisible ? OSD_HWND_INSET.bottom : 0,
  };
}

export type PhysicalRect = { x: number; y: number; width: number; height: number };
export type SurfaceRect = PhysicalRect & { visible: boolean };

/** CSS pixels to device pixels. Edges are rounded, not sizes, so no gap appears. */
export function toPhysicalRect(
  box: { left: number; top: number; right: number; bottom: number },
  scale: number,
): PhysicalRect {
  const x = Math.round(box.left * scale);
  const y = Math.round(box.top * scale);
  return {
    x,
    y,
    width: Math.max(0, Math.round(box.right * scale) - x),
    height: Math.max(0, Math.round(box.bottom * scale) - y),
  };
}

export const OSD_CONTROL_TITLES = {
  back: 'Back',
  rewind: 'Rewind 10 seconds',
  playPause: 'Play/Pause',
  forward: 'Forward 10 seconds',
  audio: 'Audio tracks',
  subtitle: 'Subtitles',
  loadSubtitle: 'Load subtitle file',
  fullscreen: 'Fullscreen',
  exitFullscreen: 'Exit fullscreen',
  aspect: 'Picture size',
} as const;
