// Worker side of the smoke test: opens the same database file as main and writes one row.
import { parentPort, workerData } from 'node:worker_threads';
import { createSqlJsDb, initSqlJsModule } from '../db/sqljs-adapter.js';

export async function writeFromWorker(dbPath: string): Promise<void> {
  await initSqlJsModule();
  const db = createSqlJsDb(dbPath);
  try {
    db.prepare('INSERT INTO smoke_check (source) VALUES (?)').run('worker');
  } finally {
    db.close();
  }
}

const smokeDbPath = (workerData as { smokeDbPath?: string } | null)?.smokeDbPath;

if (parentPort && smokeDbPath) {
  const port = parentPort;
  writeFromWorker(smokeDbPath).then(
    () => port.postMessage({ ok: true }),
    (error: unknown) =>
      port.postMessage({ ok: false, error: error instanceof Error ? error.message : String(error) }),
  );
}
