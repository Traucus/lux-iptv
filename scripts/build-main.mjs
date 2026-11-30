// Portable build of the main process and the preload. Runs on Linux and Windows.
// Usage: node scripts/build-main.mjs [--assets-only]
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, realpathSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const MIGRATIONS_SOURCE = 'src/main/db/migrations';
const MIGRATIONS_OUTPUT = 'dist/main/db/migrations';

const COMPILED_OUTPUTS = [
  'dist/main/entry.cjs',
  'dist/main/index.js',
  'dist/preload/index.js',
  'dist/main/workers/ingest-worker.js',
  'dist/main/workers/smoke-worker.js',
];

function migrationFiles(root) {
  return readdirSync(join(root, MIGRATIONS_SOURCE)).filter((name) => name.endsWith('.sql'));
}

/** Removes only the folders this build writes. The renderer build is Vite's. */
export function cleanOutput(root) {
  for (const folder of ['dist/main', 'dist/preload', 'dist/shared']) {
    rmSync(join(root, folder), { recursive: true, force: true });
  }
}

/** Files tsc does not emit: the CommonJS entry point and the SQL migrations. */
export function copyRuntimeAssets(root) {
  mkdirSync(join(root, MIGRATIONS_OUTPUT), { recursive: true });
  copyFileSync(join(root, 'src/main/entry.cjs'), join(root, 'dist/main/entry.cjs'));
  for (const name of migrationFiles(root)) {
    copyFileSync(join(root, MIGRATIONS_SOURCE, name), join(root, MIGRATIONS_OUTPUT, name));
  }
}

export function missingOutputs(root) {
  const migrations = migrationFiles(root).map((name) => `${MIGRATIONS_OUTPUT}/${name}`);
  return [...COMPILED_OUTPUTS, ...migrations].filter((path) => !existsSync(join(root, path)));
}

function compile(root, config) {
  const tsc = createRequire(join(root, 'package.json')).resolve('typescript/bin/tsc');
  const result = spawnSync(process.execPath, [tsc, '-p', config], { cwd: root, stdio: 'inherit' });
  if (result.status !== 0) {
    throw new Error(`tsc failed for ${config}`);
  }
}

function main(argv) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  if (argv.includes('--assets-only')) {
    copyRuntimeAssets(root);
    return;
  }
  cleanOutput(root);
  compile(root, 'tsconfig.main.json');
  compile(root, 'tsconfig.preload.json');
  copyRuntimeAssets(root);
  const missing = missingOutputs(root);
  if (missing.length > 0) {
    throw new Error(`build output is incomplete: ${missing.join(', ')}`);
  }
  console.info('[build-main] output complete');
}

/** Node resolves links in import.meta.url; argv keeps the path as typed. */
export function isEntryPoint(argvPath, moduleUrl) {
  return Boolean(argvPath) && pathToFileURL(realpathSync(argvPath)).href === moduleUrl;
}

if (isEntryPoint(process.argv[1], import.meta.url)) {
  main(process.argv.slice(2));
}
