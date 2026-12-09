// @vitest-environment node
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { initSqlJsModule } from '../../src/main/db/sqljs-adapter';
import { addonCheck, databaseChecks, libmpvCheck, rendererCheck } from '../../src/main/smoke/checks';
import { productionChecks, runSmokeTest } from '../../src/main/smoke/index';
import { parseSmokeArgs, runSmokeChecks } from '../../src/main/smoke/run';
import {
  awaitWorkerMessage,
  databaseWorkerVerdict,
  ingestWorkerVerdict,
} from '../../src/main/smoke/workers';
import { writeFromWorker } from '../../src/main/workers/smoke-worker';

const migrationsDir = join(__dirname, '../../src/main/db/migrations');
let dir: string;

beforeEach(async () => {
  await initSqlJsModule();
  dir = mkdtempSync(join(tmpdir(), 'lux smoke ñ-'));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe('smoke arguments', () => {
  it('is off without the flag', () => {
    expect(parseSmokeArgs(['app'])).toEqual({ enabled: false, reportPath: null });
  });

  it('reads the report path, spaces included', () => {
    expect(parseSmokeArgs(['app', '--smoke-test', '--smoke-report=C:\\a b\\r.json'])).toEqual({
      enabled: true,
      reportPath: 'C:\\a b\\r.json',
    });
  });
});

describe('smoke runner', () => {
  it('passes only when every check passes', async () => {
    const report = await runSmokeChecks([{ name: 'a', run: async () => ({ version: '1' }) }], 100);

    expect(report).toEqual({ ok: true, checks: [{ name: 'a', ok: true, details: { version: '1' } }] });
  });

  it('keeps going after a failure and names it', async () => {
    const after = vi.fn(async () => ({}));
    const report = await runSmokeChecks(
      [
        { name: 'bad', run: async () => Promise.reject(new Error('boom')) },
        { name: 'after', run: after },
      ],
      100,
    );

    expect(after).toHaveBeenCalled();
    expect(report.ok).toBe(false);
    expect(report.checks[0]).toEqual({ name: 'bad', ok: false, error: 'boom' });
  });

  it('fails a check that never finishes', async () => {
    const report = await runSmokeChecks([{ name: 'hang', run: () => new Promise(() => {}) }], 20);

    expect(report.ok).toBe(false);
    expect(report.checks[0]?.error).toMatch(/20 ms/);
  });

  it('does not pass with no checks', async () => {
    expect((await runSmokeChecks([], 10)).ok).toBe(false);
  });
});

describe('worker waiting', () => {
  const workerFile = (body: string): string => {
    const path = join(dir, `worker-${Math.random().toString(36).slice(2)}.cjs`);
    writeFileSync(path, `const { parentPort } = require('node:worker_threads');\n${body}`);
    return path;
  };

  it('resolves on the accepted message and ignores earlier ones', async () => {
    const path = workerFile(
      "parentPort.postMessage({ message: 'other' }); parentPort.postMessage({ message: 'Worker thread started' }); setInterval(() => {}, 1000);",
    );

    await expect(awaitWorkerMessage(path, {}, ingestWorkerVerdict)).resolves.toBeUndefined();
  });

  it('rejects with the error the database worker reports', async () => {
    const path = workerFile("parentPort.postMessage({ ok: false, error: 'locked' });");

    await expect(awaitWorkerMessage(path, {}, databaseWorkerVerdict)).rejects.toThrow('locked');
  });

  it('rejects when the worker exits without answering', async () => {
    await expect(awaitWorkerMessage(workerFile(''), {}, databaseWorkerVerdict)).rejects.toThrow(
      /without answering/,
    );
  });

  it('rejects when the worker cannot load', async () => {
    await expect(
      awaitWorkerMessage(join(dir, 'absent.cjs'), {}, databaseWorkerVerdict),
    ).rejects.toThrow(/absent/);
  });

  it('accepts a successful database reply', () => {
    expect(databaseWorkerVerdict({ ok: true })).toBe(true);
    expect(databaseWorkerVerdict(null)).toBeInstanceOf(Error);
  });
});

describe('production checks', () => {
  it('lists every check the spec requires, in order', () => {
    const checks = productionChecks({
      dataDir: dir,
      mainDir: dir,
      libmpvDir: dir,
      load: () => null,
      openWindow: () => Promise.reject(new Error('unused')),
    });

    expect(checks.map((check) => check.name)).toEqual([
      'database-main',
      'database-worker',
      'ingest-worker',
      'native-addon',
      'libmpv',
      'player-controls',
      'playback-log',
      'live-format',
      'renderer',
    ]);
  });

  it('fails the worker checks when the bundle is missing', async () => {
    const checks = productionChecks({
      dataDir: dir,
      mainDir: dir,
      libmpvDir: dir,
      load: () => null,
      openWindow: () => Promise.reject(new Error('unused')),
    });

    const report = await runSmokeChecks(checks, 5000);

    expect(report.checks.every((check) => !check.ok)).toBe(true);
  });
});

describe('database checks', () => {
  it('sees in main the row the worker wrote', async () => {
    const spawn = async (dbPath: string): Promise<void> => writeFromWorker(dbPath);
    const report = await runSmokeChecks(databaseChecks({ dir, migrationsDir, spawn }), 5000);

    expect(report.checks.map((c) => c.name)).toEqual(['database-main', 'database-worker']);
    expect(report.ok).toBe(true);
  });

  it('fails when the worker writes nothing', async () => {
    const spawn = async (): Promise<void> => undefined;
    const report = await runSmokeChecks(databaseChecks({ dir, migrationsDir, spawn }), 5000);

    expect(report.checks[1]?.ok).toBe(false);
  });
});

describe('native checks', () => {
  const addon = (selfTest: () => unknown, create: () => unknown = () => ({})) => ({
    create,
    selfTest,
  });

  it('loads the addon only from the libmpv folder', async () => {
    const load = vi.fn(() => addon(() => ({})));

    await addonCheck({ libmpvDir: dir, load }).run();

    expect(load).toHaveBeenCalledWith(join(dir, 'lux-libmpv.node'));
  });

  it('rejects an addon without selfTest, or a missing folder', async () => {
    await expect(addonCheck({ libmpvDir: dir, load: () => ({}) }).run()).rejects.toThrow(/selfTest/);
    await expect(addonCheck({ libmpvDir: '', load: () => addon(() => ({})) }).run()).rejects.toThrow(
      /LUX_LIBMPV_DIR/,
    );
  });

  it('passes when mpv starts from the packaged folder', async () => {
    const load = () =>
      addon(() => ({ ok: true, version: 'mpv 0.40', libraryPath: join(dir, 'libmpv-2.dll') }));

    await expect(libmpvCheck({ libmpvDir: dir, load }).run()).resolves.toMatchObject({
      version: 'mpv 0.40',
    });
  });

  it('fails when the addon cannot create a playback session', async () => {
    const load = () =>
      addon(
        () => ({ ok: true, version: 'mpv', libraryPath: join(dir, 'libmpv-2.dll') }),
        () => null,
      );

    await expect(libmpvCheck({ libmpvDir: dir, load }).run()).rejects.toThrow(/session/);
  });

  it('fails when mpv does not start', async () => {
    const load = () => addon(() => ({ ok: false, step: 'initialize', libraryPath: '' }));

    await expect(libmpvCheck({ libmpvDir: dir, load }).run()).rejects.toThrow(/initialize/);
  });

  it('fails when libmpv came from another folder', async () => {
    const load = () =>
      addon(() => ({ ok: true, version: 'mpv', libraryPath: join(dir, '..', 'libmpv-2.dll') }));

    await expect(libmpvCheck({ libmpvDir: dir, load }).run()).rejects.toThrow(/outside/);
  });
});

describe('renderer check', () => {
  const windowWith = (result: unknown) => {
    const destroy = vi.fn();
    const executeJavaScript = vi.fn(async () => result);
    return { destroy, open: async () => ({ evaluate: executeJavaScript, destroy }) };
  };

  it('passes when the bridge is exposed and the app rendered', async () => {
    const fake = windowWith({ bridge: true, rendered: true });

    await expect(rendererCheck({ open: fake.open }).run()).resolves.toEqual({
      bridge: true,
      rendered: true,
    });
    expect(fake.destroy).toHaveBeenCalled();
  });

  it.each([
    [{ bridge: false, rendered: true }],
    [{ bridge: true, rendered: false }],
    [null],
  ])('fails and closes the window for %j', async (result) => {
    const fake = windowWith(result);

    await expect(rendererCheck({ open: fake.open }).run()).rejects.toThrow(/renderer/);
    expect(fake.destroy).toHaveBeenCalled();
  });
});

describe('smoke test process', () => {
  const run = async (ok: boolean) => {
    const exit = vi.fn();
    const reportPath = join(dir, 'report.json');
    await runSmokeTest({
      reportPath,
      checks: [{ name: 'a', run: async () => (ok ? {} : Promise.reject(new Error('no'))) }],
      info: { electron: '45.5.0' },
      exit,
      timeoutMs: 100,
    });
    return { exit, report: JSON.parse(readFileSync(reportPath, 'utf8')) as { ok: boolean; info: object } };
  };

  it('writes the report and exits 0 when everything passes', async () => {
    const { exit, report } = await run(true);

    expect(report).toMatchObject({ ok: true, info: { electron: '45.5.0' } });
    expect(exit).toHaveBeenCalledWith(0);
  });

  it('exits 1 when a check fails', async () => {
    const { exit, report } = await run(false);

    expect(report.ok).toBe(false);
    expect(exit).toHaveBeenCalledWith(1);
  });

  it('exits 1 when the report cannot be written', async () => {
    const exit = vi.fn();

    await runSmokeTest({
      reportPath: join(dir, 'missing', 'report.json'),
      checks: [{ name: 'a', run: async () => ({}) }],
      info: {},
      exit,
      timeoutMs: 100,
    });

    expect(exit).toHaveBeenCalledWith(1);
  });
});
