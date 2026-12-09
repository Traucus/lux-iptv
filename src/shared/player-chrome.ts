export type PlayerTrack = { id: number; name: string; lang?: string; selected?: boolean };

export type LibmpvTrackListEntry = {
  id: number;
  type: string;
  title?: string;
  lang?: string;
  selected?: boolean;
};

export const SUBTITLE_OFF_SID = -1;

/** How the content ended after it opened: `null` while it plays. */
export type PlaybackEnd = null | 'eof' | 'error';

export type PlayerStatus = {
  currentTime: number;
  duration: number;
  buffered: number;
  fullscreen: boolean;
  ended: PlaybackEnd;
  /** Waiting for data for a while without a pause from the person. */
  stalled: boolean;
};

/** What the Info box shows. No address and no account data. */
export type PlayerStats = {
  downloadBytesPerSecond: number | null;
  bufferedSeconds: number | null;
  width: number | null;
  height: number | null;
  videoCodec: string | null;
  hardwareDecoding: string | null;
  droppedFrames: number | null;
  /** mpv's `file-format`: `mpegts`, `hls`, ... */
  container: string | null;
};

/** Formats a live channel can be asked in: a continuous stream or a playlist. */
export const STREAM_FORMATS = ['ts', 'hls'] as const;
export type StreamFormat = (typeof STREAM_FORMATS)[number];
/** What the person picks: `auto`, or a format to try first. */
export const STREAM_FORMAT_CHOICES = ['auto', ...STREAM_FORMATS] as const;
export type StreamFormatChoice = (typeof STREAM_FORMAT_CHOICES)[number];

/** ISO 639 code as mpv reports it; for subtitles also `off`. */
export const TRACK_LANG_PATTERN = /^[a-z]{2,3}$/i;
export const SUBTITLE_LANG_OFF = 'off';

export type TrackLanguages = { audioLang?: string; subtitleLang?: string };

/** mpv options that open the next file with the remembered languages. */
export function libmpvLanguageOptions(langs: TrackLanguages): Record<string, string> {
  const options: Record<string, string> = { alang: langs.audioLang ?? '' };
  if (langs.subtitleLang === SUBTITLE_LANG_OFF) {
    options.sid = 'no';
    options.slang = '';
  } else {
    options.sid = 'auto';
    options.slang = langs.subtitleLang ?? '';
  }
  return options;
}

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

/** Channels or Info panel at the right edge. The video shrinks beside it. */
export const SIDE_PANEL_WIDTH = 360;
/** Below this window width the panel leaves no useful room: the video hides. */
export const SIDE_PANEL_MIN_WINDOW = 900;

export function surfaceInsets(state: {
  osdVisible: boolean;
  nextCardVisible: boolean;
  panelOpen?: boolean;
}): Insets {
  const cardRight = state.nextCardVisible ? NEXT_EPISODE_CARD.width + 2 * NEXT_EPISODE_CARD.margin : 0;
  return {
    top: state.osdVisible ? OSD_HWND_INSET.top : 0,
    right: Math.max(cardRight, state.panelOpen ? SIDE_PANEL_WIDTH : 0),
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
