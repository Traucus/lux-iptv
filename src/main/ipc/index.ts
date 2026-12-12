import type { BrowserWindow } from 'electron';
import { app, dialog, ipcMain, shell } from 'electron';
import { join } from 'node:path';
import type { IngestOrchestrator } from '../services/ingest-orchestrator.js';
import type { TmdbKeyVault } from '../services/tmdb-key.js';
import type { SqlJsCompatDb } from '../db/sqljs-adapter.js';
import type { LibraryDb } from '../db/library.js';
import type { ConfigService } from '../services/config-service.js';
import type { TmdbService } from '../services/tmdb/service.js';
import { registerIngestHandlers } from './handlers/ingest.js';
import { registerTmdbHandlers } from './handlers/tmdb.js';
import { registerEnrichmentHandlers } from './handlers/enrichment.js';
import { registerCatalogHandlers } from './handlers/catalog.js';
import { registerFavoritesHandlers } from './handlers/favorites.js';
import { registerAppHandlers } from './handlers/app.js';
import { registerPlayerHandlers } from './handlers/player.js';
import { registerConfigHandlers } from './handlers/config.js';
import { registerEpgHandlers } from './handlers/epg.js';

export type HandlerContext = {
  mainWindow: BrowserWindow;
};

/**
 * All dependencies the consolidated IPC handler bundle needs. Each `register*`
 * call picks the slice it cares about and ignores the rest.
 *
 * Callers (main process) wire the real services here. Tests construct a
 * partial deps object with only the slices they exercise.
 */
export interface HandlerDeps {
  mainWindow: BrowserWindow;
  db: SqlJsCompatDb;
  ingestOrchestrator: IngestOrchestrator;
  tmdbVault: TmdbKeyVault;
  configService: ConfigService;
  /** library.db: favorites and TMDB cache. Favorites channels need it. */
  library?: LibraryDb;
  /** TMDB enrichment in main. Without it catalog items carry no TMDB data. */
  tmdbService?: TmdbService;
}

async function showSubtitleDialog(window: BrowserWindow): Promise<string | null> {
  const result = await dialog.showOpenDialog(window, {
    title: 'Load subtitle file',
    properties: ['openFile'],
    filters: [{ name: 'Subtitles', extensions: ['srt', 'ass'] }],
  });
  return result.canceled ? null : (result.filePaths[0] ?? null);
}

/**
 * Registers every IPC channel in one place. This is the single entry point
 * main/index.ts calls at startup. It replaces the old `notImplemented()`
 * stub pattern: every channel is now backed by a real handler.
 */
export function registerHandlers(deps: HandlerDeps): void {
  console.log('[ipc] registering handlers');
  registerIngestHandlers(ipcMain, deps.ingestOrchestrator, deps.configService);
  registerCatalogHandlers(ipcMain, {
    db: deps.db,
    loadXtreamCredentials: () => {
      const creds = deps.configService.loadCredentials();
      if (!creds?.server || !creds.username || !creds.password) return null;
      return { server: creds.server, username: creds.username, password: creds.password };
    },
    enricher: deps.tmdbService,
  });
  if (deps.library) {
    registerFavoritesHandlers(ipcMain, { library: deps.library, db: deps.db, enricher: deps.tmdbService });
  }
  registerAppHandlers(ipcMain, { openExternal: (url) => shell.openExternal(url) });
  registerEnrichmentHandlers(ipcMain, deps.tmdbService);
  registerTmdbHandlers(ipcMain, deps.tmdbVault, {
    db: deps.db,
    service: deps.tmdbService,
    people: deps.tmdbService,
  });
  registerPlayerHandlers(ipcMain, {
    db: deps.db,
    mainWindow: deps.mainWindow,
    pickSubtitleFile: () => showSubtitleDialog(deps.mainWindow),
    playbackLogPath: join(app.getPath('userData'), 'logs', 'playback.log'),
  });
  registerConfigHandlers(ipcMain, deps.configService);
  registerEpgHandlers(ipcMain, {
    db: deps.db,
    loadXtreamCredentials: () => {
      const creds = deps.configService.loadCredentials();
      if (!creds?.server || !creds.username || !creds.password) return null;
      return { server: creds.server, username: creds.username, password: creds.password };
    },
  });
  console.log('[ipc] all handlers registered');
}

// Re-export the top-level registration helper for backwards compatibility
// with older test files that import the symbol from this module.
export { ipcMain };