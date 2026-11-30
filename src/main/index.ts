import { app, BrowserWindow } from 'electron';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { initSqlJsModule } from './db/sqljs-adapter.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
import { createDb } from './db/client.js';
import { migrate, loadMigrations } from './db/migrate.js';
import { registerHandlers } from './ipc/index.js';
import { IngestOrchestrator } from './services/ingest-orchestrator.js';
import { createTmdbKeyVault } from './services/tmdb-key.js';
import { ConfigService } from './services/config-service.js';
import { createRequire } from 'node:module';
import type { SmokeWindow } from './smoke/checks.js';
import { productionChecks, runSmokeTest, SMOKE_CHECK_TIMEOUT_MS } from './smoke/index.js';
import { parseSmokeArgs } from './smoke/run.js';

const smoke = parseSmokeArgs(process.argv);

let mainWindow: BrowserWindow | null = null;
let dbHandle: ReturnType<typeof createDb> | null = null;
let ingestOrchestrator: IngestOrchestrator | null = null;

/**
 * Resolves the preload script path. The compiled main bundle lives at
 * `dist/main/index.js`, so the preload is the sibling file at
 * `dist/preload/index.js`. We use `__dirname` so the path is stable
 * across dev (vitest) and prod (electron-builder) layouts.
 */
function resolvePreloadPath(): string {
  return join(__dirname, '..', 'preload', 'index.js');
}

/**
 * Resolves the renderer entry point:
 *  - dev: load the Vite dev server on port 5173
 *  - prod: load the built `dist/renderer/index.html` via `file://`
 */
function resolveRendererTarget(): { kind: 'url'; url: string } | { kind: 'file'; file: string } {
  if (process.env.NODE_ENV === 'development') {
    return { kind: 'url', url: 'http://localhost:5173' };
  }
  return { kind: 'file', file: join(__dirname, '..', 'renderer', 'index.html') };
}

/** Single source of window options, shared by the app and the smoke test. */
function buildWindow(): BrowserWindow {
  const preloadPath = resolvePreloadPath();
  return new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 800,
    minHeight: 600,
    title: 'Lux IPTV',
    backgroundColor: '#0a0a0f',
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: false,
    },
    show: false,
    autoHideMenuBar: true,
  });
}

async function openSmokeWindow(): Promise<SmokeWindow> {
  const window = buildWindow();
  const crashed = new Promise<never>((_resolve, reject) => {
    window.webContents.once('render-process-gone', (_event, details) => {
      reject(new Error(`renderer process gone: ${details.reason}`));
    });
  });
  await Promise.race([window.loadFile(join(__dirname, '..', 'renderer', 'index.html')), crashed]);
  return {
    evaluate: (script) => Promise.race([window.webContents.executeJavaScript(script), crashed]),
    destroy: () => window.destroy(),
  };
}

function startSmokeTest(): Promise<void> {
  const libmpvDir = process.env.LUX_LIBMPV_DIR ?? '';
  return runSmokeTest({
    reportPath: smoke.reportPath,
    checks: productionChecks({
      dataDir: app.getPath('userData'),
      mainDir: __dirname,
      libmpvDir,
      load: createRequire(import.meta.url),
      openWindow: openSmokeWindow,
    }),
    info: {
      electron: process.versions.electron ?? '',
      node: process.versions.node,
      platform: process.platform,
      packaged: app.isPackaged,
      appPath: app.getAppPath(),
      userData: app.getPath('userData'),
      libmpvDir,
    },
    exit: (code) => app.exit(code),
    timeoutMs: SMOKE_CHECK_TIMEOUT_MS,
  });
}

function createWindow(): void {
  mainWindow = buildWindow();

  // Load renderer (dev server or built file)
  const target = resolveRendererTarget();
  if (target.kind === 'url') {
    void mainWindow.loadURL(target.url);
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  } else {
    void mainWindow.loadFile(target.file);
  }

  mainWindow.on('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(async () => {
  if (smoke.enabled) {
    // Self checks only: no user database, no IPC services, no visible window.
    await startSmokeTest();
    return;
  }

  // Initialize sql.js WASM module before any database operations
  await initSqlJsModule();

  // Run database migration before creating window
  try {
    const dbPath = join(app.getPath('userData'), 'catalog.db');
    dbHandle = createDb(dbPath);
    IngestOrchestrator.setDbPath(dbPath);
    const migrationsDir = join(__dirname, 'db', 'migrations');
    const migrations = loadMigrations(migrationsDir);
    migrate(dbHandle.sqlite, migrations);
    // Keep the handle open for the lifetime of the app — close on quit.

    // Create the window AFTER migration but BEFORE services that need it.
    createWindow();

    // Create services that need a live window reference (only the orchestrator
    // does — the rest take deps via the register call).
    if (!mainWindow) {
      throw new Error('Internal: mainWindow must exist by app ready');
    }
    ingestOrchestrator = new IngestOrchestrator(mainWindow);
    ingestOrchestrator.setDb(dbHandle.sqlite);
    const tmdbVault = createTmdbKeyVault(join(app.getPath('userData'), 'tmdb.key'));

    // Register every IPC channel in one shot.
    registerHandlers({
      mainWindow,
      db: dbHandle.sqlite,
      ingestOrchestrator,
      tmdbVault,
      configService: new ConfigService(app.getPath('userData')),
    });
  } catch (err) {
    console.error('Fatal: database migration failed', err);
    app.exit(1);
    return;
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('before-quit', () => {
  dbHandle?.sqlite.close();
  dbHandle = null;
  ingestOrchestrator = null;
});

app.on('window-all-closed', () => {
  // The smoke test closes its window before writing the report and exiting.
  if (!smoke.enabled && process.platform !== 'darwin') {
    app.quit();
  }
});