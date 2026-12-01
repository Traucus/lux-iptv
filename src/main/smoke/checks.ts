import { dirname, join, relative, resolve } from 'node:path';
import { createDb } from '../db/client.js';
import { loadMigrations, migrate } from '../db/migrate.js';
import { initSqlJsModule } from '../db/sqljs-adapter.js';
import type { SmokeCheck } from './run.js';

type DatabaseCheckDeps = {
  dir: string;
  migrationsDir: string;
  /** Resolves after a worker thread has written its row into the database. */
  spawn: (dbPath: string) => Promise<void>;
};

/** Main writes and closes; a worker writes to the same file; main reads both rows. */
export function databaseChecks({ dir, migrationsDir, spawn }: DatabaseCheckDeps): SmokeCheck[] {
  const dbPath = join(dir, 'smoke.db');
  return [
    {
      name: 'database-main',
      run: async () => {
        await initSqlJsModule();
        const migrations = loadMigrations(migrationsDir);
        const { sqlite } = createDb(dbPath);
        try {
          migrate(sqlite, migrations);
          sqlite.exec('CREATE TABLE smoke_check (source TEXT NOT NULL)');
          sqlite.prepare('INSERT INTO smoke_check (source) VALUES (?)').run('main');
          const row = sqlite.prepare('SELECT MAX(version) AS version FROM schema_version').get();
          const schemaVersion = Number(row?.version ?? 0);
          if (migrations.length === 0 || schemaVersion !== migrations.length) {
            throw new Error(`schema version ${schemaVersion} for ${migrations.length} migrations`);
          }
          return { schemaVersion };
        } finally {
          sqlite.close();
        }
      },
    },
    {
      name: 'database-worker',
      run: async () => {
        await spawn(dbPath);
        const { sqlite } = createDb(dbPath);
        try {
          const rows = sqlite.prepare('SELECT source FROM smoke_check ORDER BY source').all();
          const sources = rows.map((row) => String(row.source)).join(',');
          if (sources !== 'main,worker') {
            throw new Error(`expected rows from main and worker, found "${sources}"`);
          }
          return { sources };
        } finally {
          sqlite.close();
        }
      },
    },
  ];
}

type SelfTestResult = {
  ok: boolean;
  step?: string;
  version?: string;
  libraryPath?: string;
};

type ProbedAddon = {
  create: () => unknown;
  selfTest: () => SelfTestResult;
};

export type NativeDeps = {
  libmpvDir: string;
  load: (path: string) => unknown;
};

/** No fallback paths: the packaged app must find the addon where it ships it. */
export function loadAddon({ libmpvDir, load }: NativeDeps): ProbedAddon {
  if (!libmpvDir) {
    throw new Error('LUX_LIBMPV_DIR is not set');
  }
  const addon = load(join(libmpvDir, 'lux-libmpv.node')) as Partial<ProbedAddon> | null;
  if (typeof addon?.create !== 'function' || typeof addon.selfTest !== 'function') {
    throw new Error('the native addon does not export create and selfTest');
  }
  return addon as ProbedAddon;
}

export function addonCheck(deps: NativeDeps): SmokeCheck {
  return {
    name: 'native-addon',
    run: async () => {
      loadAddon(deps);
      return { libmpvDir: deps.libmpvDir };
    },
  };
}

export function libmpvCheck(deps: NativeDeps): SmokeCheck {
  return {
    name: 'libmpv',
    run: async () => {
      const result = loadAddon(deps).selfTest();
      if (!result.ok) {
        throw new Error(`mpv did not start (step: ${result.step ?? 'unknown'})`);
      }
      const libraryPath = result.libraryPath ?? '';
      if (!libraryPath || relative(resolve(deps.libmpvDir), dirname(resolve(libraryPath))) !== '') {
        throw new Error(`libmpv was loaded from outside LUX_LIBMPV_DIR: "${libraryPath}"`);
      }
      // `create` is what playback uses: it must return a session, not only load.
      if (!loadAddon(deps).create()) {
        throw new Error('the addon could not create a playback session');
      }
      return { version: result.version ?? '', libraryPath };
    },
  };
}

export type SmokeWindow = {
  evaluate: (script: string) => Promise<unknown>;
  destroy: () => void;
};

/** Waits up to 10 s for the preload bridge and for React to render into #root. */
const RENDERER_PROBE = `new Promise((resolve) => {
  const started = Date.now();
  const probe = () => {
    const state = {
      bridge: typeof window.luxAPI?.player?.play === 'function'
        && typeof window.luxAPI?.config?.hasSource === 'function',
      rendered: (document.getElementById('root')?.childElementCount ?? 0) > 0,
    };
    if ((state.bridge && state.rendered) || Date.now() - started > 10000) resolve(state);
    else setTimeout(probe, 100);
  };
  probe();
})`;

export function rendererCheck({ open }: { open: () => Promise<SmokeWindow> }): SmokeCheck {
  return {
    name: 'renderer',
    run: async () => {
      const window = await open();
      try {
        const state = (await window.evaluate(RENDERER_PROBE)) as {
          bridge?: boolean;
          rendered?: boolean;
        } | null;
        const bridge = state?.bridge === true;
        const rendered = state?.rendered === true;
        if (!bridge || !rendered) {
          throw new Error(`renderer is not ready: bridge=${bridge} rendered=${rendered}`);
        }
        return { bridge, rendered };
      } finally {
        window.destroy();
      }
    },
  };
}
