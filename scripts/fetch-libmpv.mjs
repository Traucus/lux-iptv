// Puts the pinned libmpv in vendor/libmpv. Keeps its own verified copy outside the repo.
// Usage: node scripts/fetch-libmpv.mjs
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  createReadStream,
  createWriteStream,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';

export function readArtifact(manifestPath) {
  return JSON.parse(readFileSync(manifestPath, 'utf8'));
}

export function cacheDirectory(env, platform, home) {
  if (env.LUX_BUILD_CACHE) return env.LUX_BUILD_CACHE;
  if (platform === 'win32' && env.LOCALAPPDATA) {
    return join(env.LOCALAPPDATA, 'lux-iptv', 'build-cache');
  }
  return join(home, '.cache', 'lux-iptv', 'build-cache');
}

async function sha256Of(path) {
  const hash = createHash('sha256');
  await pipeline(createReadStream(path), hash);
  return hash.digest('hex');
}

async function verify(path, artifact) {
  const size = statSync(path).size;
  if (size !== artifact.size) {
    throw new Error(`${path}: size ${size} differs from the pinned ${artifact.size} (SHA-256 not trusted)`);
  }
  const actual = await sha256Of(path);
  if (actual !== artifact.sha256) {
    throw new Error(`${path}: SHA-256 ${actual} differs from the pinned ${artifact.sha256}`);
  }
}

async function downloadFile(url, target) {
  const response = await fetch(url, { signal: AbortSignal.timeout(10 * 60 * 1000) });
  if (!response.ok || !response.body) {
    throw new Error(`download failed with HTTP ${response.status}`);
  }
  await pipeline(Readable.fromWeb(response.body), createWriteStream(target));
}

/** Windows ships bsdtar, which reads 7z. Another tar on PATH may not. */
async function extractMember(archive, into, member) {
  if (process.platform !== 'win32') {
    throw new Error('extracting the 7z artifact is only supported on Windows');
  }
  const tar = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe');
  const result = spawnSync(tar, ['-xf', archive, '-C', into, member], { stdio: 'inherit' });
  if (result.status !== 0) {
    throw new Error(`tar could not extract ${member}`);
  }
}

/** A cached copy that does not match is reported, never silently replaced. */
async function ensureCached(artifact, cache, download) {
  const cached = join(cache, artifact.fileName);
  if (existsSync(cached)) {
    await verify(cached, artifact);
    return cached;
  }
  mkdirSync(cache, { recursive: true });
  const partial = `${cached}.${process.pid}.part`;
  try {
    await download(artifact.url, partial);
    await verify(partial, artifact);
    renameSync(partial, cached);
  } finally {
    rmSync(partial, { force: true });
  }
  return cached;
}

export async function fetchLibmpv({
  artifact,
  cache,
  dest,
  download = downloadFile,
  extract = extractMember,
}) {
  const archive = await ensureCached(artifact, cache, download);
  const unpacked = mkdtempSync(join(tmpdir(), 'lux-libmpv-'));
  try {
    await extract(archive, unpacked, artifact.library);
    const library = join(unpacked, artifact.library);
    if (!existsSync(library)) {
      throw new Error(`the archive does not contain ${artifact.library}`);
    }
    mkdirSync(dest, { recursive: true });
    copyFileSync(library, join(dest, artifact.library));
    writeFileSync(
      join(dest, 'SOURCE.txt'),
      `${artifact.library}\nSource: ${artifact.url}\nSHA-256 of the archive: ${artifact.sha256}\n`,
    );
  } finally {
    rmSync(unpacked, { recursive: true, force: true });
  }
}

async function main() {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const artifact = readArtifact(join(root, 'scripts', 'libmpv-artifact.json'));
  const cache = cacheDirectory(process.env, process.platform, homedir());
  const dest = join(root, 'vendor', 'libmpv');
  await fetchLibmpv({ artifact, cache, dest });
  console.info(`[fetch-libmpv] ${artifact.library} ready in ${dest} (cache: ${cache})`);
}

/** Node resolves links in import.meta.url; argv keeps the path as typed. */
export function isEntryPoint(argvPath, moduleUrl) {
  return Boolean(argvPath) && pathToFileURL(realpathSync(argvPath)).href === moduleUrl;
}

if (isEntryPoint(process.argv[1], import.meta.url)) {
  main().catch((error) => {
    console.error(`[fetch-libmpv] ${error.message}`);
    process.exitCode = 1;
  });
}
