import {
  STREAM_FORMAT_CHOICES,
  type StreamFormat,
  type StreamFormatChoice,
} from '../../../../shared/player-chrome';
import { createLuxAPI } from '../../../lib/api';
import { readTrackLanguages } from './track-language';
import type { PlaybackSource } from './types';

const CHOICE_KEY = 'lux.player.streamFormat';
const WORKED_KEY = 'lux.player.workedFormat';
/** After this, MPEG-TS is tried again: it may have failed only that once. */
export const HLS_MEMORY_MS = 24 * 60 * 60 * 1000;

type Worked = Record<string, { format: StreamFormat; at: number }>;

export function readFormatChoice(): StreamFormatChoice {
  const stored = window.localStorage.getItem(CHOICE_KEY);
  return STREAM_FORMAT_CHOICES.find((choice) => choice === stored) ?? 'auto';
}

/** What the channel on screen opened with, so a cut does not change it. */
let playing: { id: number; format: StreamFormat } | null = null;

export function saveFormatChoice(choice: StreamFormatChoice): void {
  window.localStorage.setItem(CHOICE_KEY, choice);
  // A new choice applies at once, also to the channel on screen.
  playing = null;
}

function readWorked(): Worked {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(WORKED_KEY) ?? '{}') as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Worked) : {};
  } catch {
    return {};
  }
}

function workedFormat(id: number): StreamFormat | null {
  const entry = readWorked()[id];
  if (entry?.format === 'ts') return 'ts';
  if (entry?.format === 'hls' && Date.now() - entry.at <= HLS_MEMORY_MS) return 'hls';
  return null;
}

function rememberWorked(id: number, format: StreamFormat): void {
  const worked = readWorked();
  const previous = worked[id];
  // Opening again what already worked does not restart the day.
  if (previous?.format === format && workedFormat(id) === format) return;
  worked[id] = { format, at: Date.now() };
  window.localStorage.setItem(WORKED_KEY, JSON.stringify(worked));
}

/**
 * `player:play` with what the person chose before: languages and, live, format.
 * `again` reopens what was on screen, in the same format if it still opens.
 */
export async function playContent(type: PlaybackSource['type'], id: number, again = false) {
  const live = type === 'live';
  const current = live && again && playing?.id === id ? playing.format : null;
  const choice = current ?? (live ? readFormatChoice() : 'auto');
  const worked = live && choice === 'auto' ? workedFormat(id) : null;
  const result = await createLuxAPI().player.play({
    type,
    id,
    ...readTrackLanguages(),
    ...(choice !== 'auto' ? { streamFormat: choice } : {}),
    ...(worked ? { workedFormat: worked } : {}),
  });
  const opened = result.data?.streamFormat;
  if (live && opened) {
    playing = { id, format: opened };
    // Only what `auto` found by itself is worth remembering. Reopening in the
    // same format tried nothing else, so it does not restart the day.
    if (readFormatChoice() === 'auto' && opened !== current) rememberWorked(id, opened);
  }
  return result;
}
