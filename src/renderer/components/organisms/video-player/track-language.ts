import {
  SUBTITLE_LANG_OFF,
  SUBTITLE_OFF_SID,
  TRACK_LANG_PATTERN,
  type PlayerTrack,
  type TrackLanguages,
} from '../../../../shared/player-chrome';

const AUDIO_KEY = 'lux.player.audioLang';
const SUBTITLE_KEY = 'lux.player.subtitleLang';

type KeyValueStore = Pick<Storage, 'getItem' | 'setItem'>;

function defaultStore(): KeyValueStore | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function valid(value: string | null | undefined): value is string {
  return typeof value === 'string' && TRACK_LANG_PATTERN.test(value);
}

/** Languages the person chose last, for the next `player:play`. */
export function readTrackLanguages(store: KeyValueStore | null = defaultStore()): TrackLanguages {
  const audio = store?.getItem(AUDIO_KEY);
  const subtitle = store?.getItem(SUBTITLE_KEY);
  const subtitleLang = subtitle === SUBTITLE_LANG_OFF || valid(subtitle) ? subtitle : null;
  return {
    ...(valid(audio) ? { audioLang: audio } : {}),
    ...(subtitleLang ? { subtitleLang } : {}),
  };
}

/** A track without a language changes nothing: there is nothing to apply next time. */
export function rememberAudioTrack(
  aid: number,
  tracks: PlayerTrack[],
  store: KeyValueStore | null = defaultStore(),
): void {
  const lang = tracks.find((track) => track.id === aid)?.lang;
  if (valid(lang)) store?.setItem(AUDIO_KEY, lang);
}

export function rememberSubtitleTrack(
  sid: number,
  tracks: PlayerTrack[],
  store: KeyValueStore | null = defaultStore(),
): void {
  if (sid === SUBTITLE_OFF_SID) {
    store?.setItem(SUBTITLE_KEY, SUBTITLE_LANG_OFF);
    return;
  }
  const lang = tracks.find((track) => track.id === sid)?.lang;
  if (valid(lang)) store?.setItem(SUBTITLE_KEY, lang);
}
