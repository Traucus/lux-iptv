import { z } from 'zod';
import {
  ASPECT_MODES,
  STREAM_FORMATS,
  STREAM_FORMAT_CHOICES,
  SUBTITLE_LANG_OFF,
  TRACK_LANG_PATTERN,
} from '../player-chrome.js';

/**
 * Zod schemas for player IPC channel inputs. These are the single source of
 * truth shared between the main process (handler validation) and the preload
 * (typed call signatures). The renderer should never construct these
 * payloads directly — it imports the inferred TypeScript types instead.
 */

const ContentTypeSchema = z.enum(['live', 'movie', 'series', 'episode']);

/**
 * `player:getSource` input — identifies a catalog row. Main returns its type,
 * id and media format only; playback itself goes through `player:play`.
 */
export const PlayerGetSourceInputSchema = z.object({
  type: ContentTypeSchema,
  id: z.number().int().positive(),
});

export type PlayerGetSourceInputParsed = z.infer<typeof PlayerGetSourceInputSchema>;

/**
 * `player:reportError` input — used by the renderer to report non-fatal
 * playback problems (manifest stalls, decode warnings, etc.) back to main.
 * Main logs the error with the catalog context for diagnostics. There is no
 * persistence in this slice — that lives in the analytics slice (post-MVP).
 */
export const PlayerReportErrorInputSchema = z.object({
  code: z.string().min(1).max(64),
  message: z.string().min(1).max(1024),
  ctx: z.record(z.unknown()).optional(),
});

export type PlayerReportErrorInputParsed = z.infer<typeof PlayerReportErrorInputSchema>;

/**
 * `player:reportProgress` input — used by the renderer to forward resume
 * position updates to main. Main currently logs only; persistence lands in
 * the VOD Resume slice (renderer-side IndexedDB).
 */
export const PlayerReportProgressInputSchema = z.object({
  type: ContentTypeSchema,
  id: z.number().int().positive(),
  position: z.number().min(0),
  duration: z.number().min(0),
});

export type PlayerReportProgressInputParsed = z.infer<typeof PlayerReportProgressInputSchema>;

/**
 * `player:getNextEpisode` input — given the current episode, return the next
 * episode in series order (same season first; cross-season when at the end).
 */
export const PlayerGetNextEpisodeInputSchema = z.object({
  episodeId: z.number().int().positive(),
});

export type PlayerGetNextEpisodeInputParsed = z.infer<typeof PlayerGetNextEpisodeInputSchema>;

const PlayableTypeSchema = z.enum(['live', 'movie', 'episode']);

/**
 * `player:play` input — main loads the catalog origin URL in-process via libmpv.
 */
export const PlayerPlayInputSchema = z.object({
  type: PlayableTypeSchema,
  id: z.number().int().positive(),
  audioLang: z.string().regex(TRACK_LANG_PATTERN).optional(),
  subtitleLang: z.union([z.string().regex(TRACK_LANG_PATTERN), z.literal(SUBTITLE_LANG_OFF)]).optional(),
  /** Live only: what the person picked, and what opened last for this channel. */
  streamFormat: z.enum(STREAM_FORMAT_CHOICES).optional(),
  workedFormat: z.enum(STREAM_FORMATS).optional(),
});

export type PlayerPlayInputParsed = z.infer<typeof PlayerPlayInputSchema>;

export const PlayerStopInputSchema = z.object({}).strict();

export type PlayerStopInputParsed = z.infer<typeof PlayerStopInputSchema>;

export const PlayerSetAudioTrackInputSchema = z.object({ aid: z.number().int() });
export const PlayerSetSubtitleTrackInputSchema = z.object({ sid: z.number().int() });
export const PlayerSetAspectInputSchema = z.object({ mode: z.enum(ASPECT_MODES) });
export const PlayerSeekInputSchema = z.object({ time: z.number().min(0) });
export const PlayerSetFullScreenInputSchema = z.object({ fullscreen: z.boolean() });
export const PlayerSetPausedInputSchema = z.object({ paused: z.boolean() });

/** Physical pixels relative to the window content. Bounds keep Win32 coordinates sane. */
const SurfaceCoordinate = z.number().int().min(-32767).max(32767);
const SurfaceSize = z.number().int().min(0).max(32767);

export const PlayerSetSurfaceInputSchema = z.object({
  x: SurfaceCoordinate,
  y: SurfaceCoordinate,
  width: SurfaceSize,
  height: SurfaceSize,
  visible: z.boolean(),
});
