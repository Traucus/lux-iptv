import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  addonCheck,
  databaseChecks,
  libmpvCheck,
  rendererCheck,
  type SmokeWindow,
} from './checks.js';
import { liveFormatCheck } from './live-format-check.js';
import { playbackLogCheck } from './playback-log-check.js';
import { playerControlsCheck } from './player-controls.js';
import { runSmokeChecks, type SmokeCheck, type SmokeDetails } from './run.js';
import { awaitWorkerMessage, databaseWorkerVerdict, ingestWorkerVerdict } from './workers.js';

export const SMOKE_CHECK_TIMEOUT_MS = 30_000;

type ProductionDeps = {
  /** Temporary data folder of this run. */
  dataDir: string;
  /** Folder of the compiled main bundle (dist/main). */
  mainDir: string;
  libmpvDir: string;
  load: (path: string) => unknown;
  openWindow: () => Promise<SmokeWindow>;
};

export function productionChecks(deps: ProductionDeps): SmokeCheck[] {
  const workers = join(deps.mainDir, 'workers');
  const native = { libmpvDir: deps.libmpvDir, load: deps.load };
  return [
    ...databaseChecks({
      dir: deps.dataDir,
      migrationsDir: join(deps.mainDir, 'db', 'migrations'),
      spawn: (dbPath) =>
        awaitWorkerMessage(
          join(workers, 'smoke-worker.js'),
          { smokeDbPath: dbPath },
          databaseWorkerVerdict,
        ),
    }),
    {
      name: 'ingest-worker',
      run: () =>
        awaitWorkerMessage(join(workers, 'ingest-worker.js'), { jobId: 'smoke' }, ingestWorkerVerdict),
    },
    addonCheck(native),
    libmpvCheck(native),
    playerControlsCheck({ ...native, dir: deps.dataDir }),
    playbackLogCheck({ ...native, dir: deps.dataDir }),
    liveFormatCheck(native),
    rendererCheck({ open: deps.openWindow }),
  ];
}

type SmokeTestOptions = {
  reportPath: string | null;
  checks: SmokeCheck[];
  info: SmokeDetails;
  exit: (code: number) => void;
  timeoutMs: number;
};

/** Exit code 0 only when every check passed and the report was written. */
export async function runSmokeTest(options: SmokeTestOptions): Promise<void> {
  try {
    const report = await runSmokeChecks(options.checks, options.timeoutMs);
    const text = JSON.stringify({ ...report, info: options.info }, null, 2);
    process.stdout.write(`[smoke] ${text}\n`);
    if (options.reportPath) {
      writeFileSync(options.reportPath, text);
    }
    options.exit(report.ok ? 0 : 1);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`[smoke] could not finish: ${message}\n`);
    options.exit(1);
  }
}
