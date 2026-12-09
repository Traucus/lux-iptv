import type { BrowserWindow, IpcMain } from 'electron';
import type { SqlJsCompatDb } from '../../db/sqljs-adapter.js';
import type { Episode, IpcResult } from '../../../shared/types/ipc.js';
import type { MediaFormat } from '../../../shared/types/player.js';
import {
  PlayerGetSourceInputSchema,
  PlayerReportErrorInputSchema,
  PlayerReportProgressInputSchema,
  PlayerGetNextEpisodeInputSchema,
  PlayerPlayInputSchema,
  PlayerStopInputSchema,
} from '../../../shared/schemas/player.js';
import { createLibmpvEngine, type LibmpvEngine } from '../../player/libmpv-engine.js';
import { createPlaybackRecorder } from '../../player/playback-log.js';
import { createLiveOpener } from '../../player/live-format.js';
import { invalidInput, registerPlayerControlHandlers } from './player-controls.js';

/**
 * Player IPC handlers. Controls of the running playback live in
 * `player-controls.ts`. The channels here split into three flavors:
 *  - **Resolvers** (`getSource`, `getNextEpisode`): read
 *    catalog/episode state and return a payload. The renderer's React Query
 *    cache keys off the resolved payload, so caching is implicitly safe.
 *  - **Telemetry sinks** (`reportError`, `reportProgress`): fire-and-forget
 *    from the renderer. We log to main and intentionally do NOT persist in
 *    this slice — VOD resume lives in renderer-side IndexedDB.
 *
 * None of the resolvers mutates DB state.
 *
 * @param deps.db - The catalog SQLite handle.
 */
export interface PlayerHandlerDeps {
  db: SqlJsCompatDb;
  mainWindow?: BrowserWindow;
  libmpvEngine?: LibmpvEngine;
  pickSubtitleFile?: () => Promise<string | null>;
  /** Redacted diagnostics of each playback. Off when absent. */
  playbackLogPath?: string;
}

function notFound(message: string): IpcResult<never> {
  return { error: { code: 'NOT_FOUND', message } };
}

function tableForType(type: 'live' | 'movie' | 'series'): string {
  switch (type) {
    case 'live':
      return 'live_channels';
    case 'movie':
      return 'vod_movies';
    case 'series':
      return 'series';
  }
}

interface CatalogRow {
  id: number;
  name: string;
  url: string;
  http_headers: string | null;
  media_format: string | null;
}

function loadRowByContentId(
  db: SqlJsCompatDb,
  type: 'live' | 'movie' | 'series',
  id: number,
): CatalogRow | null {
  const table = tableForType(type);
  // Episode rows live in a separate table; handled below for type='episode'.
  const row = db
    .prepare(`SELECT id, name, url, http_headers, media_format FROM ${table} WHERE id = ?`)
    .get(id) as CatalogRow | undefined;
  return row ?? null;
}

function loadEpisodeRow(db: SqlJsCompatDb, id: number): CatalogRow | null {
  const row = db
    .prepare(
      `SELECT id, name, url, http_headers, media_format FROM episodes WHERE id = ?`,
    )
    .get(id) as CatalogRow | undefined;
  return row ?? null;
}

function resolveMediaFormat(raw: string | null): MediaFormat {
  const v = (raw ?? 'unknown') as MediaFormat;
  const allowed: MediaFormat[] = ['hls', 'mp4', 'dash', 'ts', 'unknown'];
  return allowed.includes(v) ? v : 'unknown';
}

function parseHttpHeaders(raw: string | null): Record<string, string> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, string>;
    }
  } catch {
    return {};
  }
  return {};
}

export function registerPlayerHandlers(ipcMain: IpcMain, deps: PlayerHandlerDeps): void {
  const engine = deps.libmpvEngine ?? createLibmpvEngine();
  const recorder = deps.playbackLogPath
    ? createPlaybackRecorder({ filePath: deps.playbackLogPath, source: engine })
    : null;
  const opener = createLiveOpener(engine, recorder);
  // ─── player:getSource ──────────────────────────────────────────────────
  // getSource is format/metadata only; happy-path playback is origin URL via in-process libmpv player:play.
  ipcMain.handle('player:getSource', async (_event, input: unknown) => {
    const result = PlayerGetSourceInputSchema.safeParse(input);
    if (!result.success) {
      return invalidInput(result.error.issues);
    }
    const { type, id } = result.data;
    const row = type === 'episode' ? loadEpisodeRow(deps.db, id) : loadRowByContentId(deps.db, type, id);
    if (!row) {
      return notFound(`${type} id ${id} not found`);
    }
    return {
      data: {
        type,
        id,
        mediaFormat: resolveMediaFormat(row.media_format),
        title: row.name,
      },
    };
  });

  // ─── player:play ───────────────────────────────────────────────────────
  // Origin URL + item headers into in-process libmpv.
  ipcMain.handle('player:play', async (_event, input: unknown) => {
    const parsed = PlayerPlayInputSchema.safeParse(input);
    if (!parsed.success) {
      return invalidInput(parsed.error.issues);
    }
    const { type, id, audioLang, subtitleLang, streamFormat, workedFormat } = parsed.data;
    const row = type === 'episode' ? loadEpisodeRow(deps.db, id) : loadRowByContentId(deps.db, type, id);
    if (!row) {
      return notFound(`${type} id ${id} not found`);
    }
    const nativeWindowHandle = deps.mainWindow?.getNativeWindowHandle();
    const { result, format } = await opener.open({
      type,
      id,
      url: row.url,
      httpHeaders: parseHttpHeaders(row.http_headers),
      languages: {
        ...(audioLang ? { audioLang } : {}),
        ...(subtitleLang ? { subtitleLang } : {}),
      },
      ...(nativeWindowHandle ? { nativeWindowHandle } : {}),
      ...(streamFormat ? { choice: streamFormat } : {}),
      ...(workedFormat ? { worked: workedFormat } : {}),
    });
    // The address carries the account: it never goes to the console.
    console.info('[player:play]', {
      type,
      id,
      hasHwnd: Boolean(nativeWindowHandle),
      ok: result.ok,
      error: result.ok ? undefined : result.error,
    });
    if (!result.ok) {
      return { error: result.error };
    }
    return { data: { engine: result.engine, ...(format ? { streamFormat: format } : {}) } };
  });

  ipcMain.handle('player:stop', async (_event, input: unknown) => {
    const parsed = PlayerStopInputSchema.safeParse(input ?? {});
    if (!parsed.success) {
      return invalidInput(parsed.error.issues);
    }
    // Before the engine stops: it fails a pending open, which must not fall back.
    opener.cancel();
    await engine.stop();
    recorder?.end();
    return { data: { stopped: true } };
  });

  registerPlayerControlHandlers(ipcMain, {
    engine,
    ...(deps.mainWindow ? { mainWindow: deps.mainWindow } : {}),
    ...(deps.pickSubtitleFile ? { pickSubtitleFile: deps.pickSubtitleFile } : {}),
  });

  // ─── player:reportError ────────────────────────────────────────────────
  // Fire-and-forget telemetry. We log to stdout (which the main process
  // captures). No persistence in this slice.
  ipcMain.handle('player:reportError', async (_event, input: unknown) => {
    const result = PlayerReportErrorInputSchema.safeParse(input);
    if (!result.success) {
      return invalidInput(result.error.issues);
    }
    const { code, message, ctx } = result.data;
    // eslint-disable-next-line no-console
    console.warn(`[player:reportError] code=${code} message=${message}`, ctx ?? {});
    return { data: undefined };
  });

  // ─── player:reportProgress ─────────────────────────────────────────────
  // Currently logging only; resume persistence lives in renderer-side
  // IndexedDB. We accept the channel so the preload has a stable surface.
  ipcMain.handle('player:reportProgress', async (_event, input: unknown) => {
    const result = PlayerReportProgressInputSchema.safeParse(input);
    if (!result.success) {
      return invalidInput(result.error.issues);
    }
    const { type, id, position, duration } = result.data;
    // eslint-disable-next-line no-console
    console.debug(
      `[player:reportProgress] type=${type} id=${id} pos=${position.toFixed(1)}/${duration.toFixed(1)}`,
    );
    return { data: undefined };
  });

  // ─── player:getNextEpisode ─────────────────────────────────────────────
  // Returns the next episode in series order: prefer the next episode of
  // the same season; if at the end of the season, jump to the first episode
  // of the next season. Returns null at the end of the series.
  ipcMain.handle('player:getNextEpisode', async (_event, input: unknown) => {
    const result = PlayerGetNextEpisodeInputSchema.safeParse(input);
    if (!result.success) {
      return invalidInput(result.error.issues);
    }
    const { episodeId } = result.data;
    const current = deps.db
      .prepare(
        `SELECT id, series_id, name, url, season, episode, cover, added_at
         FROM episodes
         WHERE id = ?`,
      )
      .get(episodeId) as
      | { id: number; series_id: number; name: string; url: string; season: number; episode: number; cover: string | null; added_at: number }
      | undefined;
    if (!current) {
      return notFound(`episode ${episodeId} not found`);
    }
    // Try same-season next episode first.
    const sameSeasonNext = deps.db
      .prepare(
        `SELECT id, series_id, name, url, season, episode, cover, added_at
         FROM episodes
         WHERE series_id = ? AND season = ? AND episode > ?
         ORDER BY episode ASC
         LIMIT 1`,
      )
      .get(current.series_id, current.season, current.episode) as
      | { id: number; series_id: number; name: string; url: string; season: number; episode: number; cover: string | null; added_at: number }
      | undefined;
    if (sameSeasonNext) {
      return { data: toEpisode(sameSeasonNext) };
    }
    // Fall through to the first episode of the next season.
    const nextSeason = deps.db
      .prepare(
        `SELECT id, series_id, name, url, season, episode, cover, added_at
         FROM episodes
         WHERE series_id = ? AND season > ?
         ORDER BY season ASC, episode ASC
         LIMIT 1`,
      )
      .get(current.series_id, current.season) as
      | { id: number; series_id: number; name: string; url: string; season: number; episode: number; cover: string | null; added_at: number }
      | undefined;
    if (nextSeason) {
      return { data: toEpisode(nextSeason) };
    }
    return { data: null };
  });
}

function toEpisode(row: {
  id: number;
  series_id: number;
  name: string;
  url: string;
  season: number;
  episode: number;
  cover: string | null;
  added_at: number;
}): Episode {
  return {
    id: row.id,
    seriesId: row.series_id,
    name: row.name,
    url: row.url,
    season: row.season,
    episode: row.episode,
    cover: row.cover,
    addedAt: row.added_at,
  };
}