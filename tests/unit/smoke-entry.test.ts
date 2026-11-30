// @vitest-environment node
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect, vi } from 'vitest';

type EntryOptions = {
  argv: string[];
  packaged: boolean;
  env?: Record<string, string>;
  load?: () => Promise<unknown>;
};

/** Runs the real entry.cjs against a fake Electron; only the ESM import is replaced. */
function runEntry(options: EntryOptions) {
  const source = readFileSync(join(__dirname, '../../src/main/entry.cjs'), 'utf8').replace(
    "import('./index.js')",
    'loadMain()',
  );
  const calls: string[] = [];
  const app = {
    isPackaged: options.packaged,
    setPath: vi.fn((name: string, value: string) => calls.push(`setPath ${name} ${value}`)),
    exit: vi.fn(),
    disableHardwareAcceleration: vi.fn(),
  };
  const modules: Record<string, unknown> = {
    electron: { app },
    'node:path': { join },
    'node:fs': { mkdtempSync: (prefix: string) => `${prefix}new` },
    'node:os': { tmpdir: () => '/temp' },
  };
  const env: Record<string, string | undefined> = { ...options.env };
  const loadMain = vi.fn(() => {
    calls.push('load');
    return (options.load ?? (() => Promise.resolve()))();
  });
  const evaluate = new Function('require', 'process', '__dirname', 'console', 'loadMain', source);
  evaluate(
    (name: string) => modules[name],
    { argv: options.argv, env, resourcesPath: '/resources', platform: 'linux' },
    '/app/dist/main',
    { info: () => undefined, error: () => undefined },
    loadMain,
  );
  return { app, env, calls };
}

describe('smoke test entry point (C03)', () => {
  it('moves userData to a new temporary folder before the app loads', () => {
    const { calls } = runEntry({ argv: ['app', '--smoke-test'], packaged: true });

    expect(calls).toEqual([`setPath userData ${join('/temp', 'lux-smoke-')}new`, 'load']);
  });

  it('keeps the user data folder in a normal start', () => {
    const { app } = runEntry({ argv: ['app'], packaged: true });

    expect(app.setPath).not.toHaveBeenCalled();
  });

  it('checks the packaged libmpv folder even if the environment names another', () => {
    const { env } = runEntry({
      argv: ['app', '--smoke-test'],
      packaged: true,
      env: { LUX_LIBMPV_DIR: '/elsewhere' },
    });

    expect(env.LUX_LIBMPV_DIR).toBe(join('/resources', 'libmpv'));
  });

  it('keeps an explicit libmpv folder in a normal start', () => {
    const { env } = runEntry({
      argv: ['app'],
      packaged: true,
      env: { LUX_LIBMPV_DIR: '/elsewhere' },
    });

    expect(env.LUX_LIBMPV_DIR).toBe('/elsewhere');
  });

  it('exits 1 when the smoke test cannot load the app', async () => {
    const { app } = runEntry({
      argv: ['app', '--smoke-test'],
      packaged: true,
      load: () => Promise.reject(new Error('broken bundle')),
    });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(app.exit).toHaveBeenCalledWith(1);
  });
});
