// @vitest-environment node
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, beforeEach, describe, it, expect } from 'vitest';
import {
  cleanOutput,
  copyRuntimeAssets,
  isEntryPoint as isBuildEntry,
  missingOutputs,
} from '../../scripts/build-main.mjs';
import { isEntryPoint as isFetchEntry } from '../../scripts/fetch-libmpv.mjs';

let root: string;

function put(path: string, content = 'x'): void {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), content);
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'lux build ñ-'));
  put('src/main/entry.cjs', 'entry');
  put('src/main/db/migrations/0000_first.sql', 'first');
  put('src/main/db/migrations/0001_second.sql', 'second');
  put('src/main/db/migrations/meta/_journal.json', '{}');
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('script entry points (C03)', () => {
  it.each([
    ['build-main', isBuildEntry],
    ['fetch-libmpv', isFetchEntry],
  ])('%s runs when started through a link to its folder', (name, isEntryPoint) => {
    const scripts = join(__dirname, '../../scripts');
    const link = join(root, 'linked');
    // A junction needs no privilege on Windows; elsewhere it is a symlink.
    symlinkSync(scripts, link, 'junction');
    const moduleUrl = pathToFileURL(join(realpathSync(scripts), `${name}.mjs`)).href;

    expect(isEntryPoint(join(link, `${name}.mjs`), moduleUrl)).toBe(true);
    expect(isEntryPoint(join(root, 'src/main/entry.cjs'), moduleUrl)).toBe(false);
    expect(isEntryPoint(undefined, moduleUrl)).toBe(false);
  });
});

describe('portable main build (C03)', () => {
  it('removes stale output and leaves the renderer build alone', () => {
    put('dist/main/old.js');
    put('dist/preload/old.js');
    put('dist/shared/old.js');
    put('dist/renderer/index.html');

    cleanOutput(root);

    expect(existsSync(join(root, 'dist/main'))).toBe(false);
    expect(existsSync(join(root, 'dist/preload'))).toBe(false);
    expect(existsSync(join(root, 'dist/shared'))).toBe(false);
    expect(existsSync(join(root, 'dist/renderer/index.html'))).toBe(true);
  });

  it('copies the entry point and every SQL migration', () => {
    copyRuntimeAssets(root);

    expect(readFileSync(join(root, 'dist/main/entry.cjs'), 'utf8')).toBe('entry');
    expect(readFileSync(join(root, 'dist/main/db/migrations/0001_second.sql'), 'utf8')).toBe('second');
    expect(existsSync(join(root, 'dist/main/db/migrations/meta'))).toBe(false);
  });

  it('names every missing output, including a migration', () => {
    copyRuntimeAssets(root);
    rmSync(join(root, 'dist/main/db/migrations/0001_second.sql'));

    const missing = missingOutputs(root);

    expect(missing).toContain('dist/preload/index.js');
    expect(missing).toContain('dist/main/index.js');
    expect(missing).toContain('dist/main/db/migrations/0001_second.sql');
    expect(missing).not.toContain('dist/main/entry.cjs');
  });

  it('reports nothing when the output is complete', () => {
    copyRuntimeAssets(root);
    put('dist/main/index.js');
    put('dist/preload/index.js');
    put('dist/main/workers/ingest-worker.js');
    put('dist/main/workers/smoke-worker.js');

    expect(missingOutputs(root)).toEqual([]);
  });
});
