// @vitest-environment node
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { cacheDirectory, fetchLibmpv, readArtifact } from '../../scripts/fetch-libmpv.mjs';

const content = Buffer.from('pinned archive bytes');
const artifact = {
  url: 'https://example.test/mpv.7z',
  fileName: 'mpv.7z',
  size: content.length,
  sha256: createHash('sha256').update(content).digest('hex'),
  library: 'libmpv-2.dll',
};

let root: string;
let cache: string;
let dest: string;

const download = vi.fn(async (_url: string, target: string) => {
  writeFileSync(target, content);
});
const extract = vi.fn(async (_archive: string, into: string, member: string) => {
  writeFileSync(join(into, member), 'dll');
});

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'lux-fetch-'));
  cache = join(root, 'cache');
  dest = join(root, 'vendor', 'libmpv');
  download.mockClear();
  extract.mockClear();
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('pinned libmpv artifact (C03)', () => {
  it('pins the artifact the user confirmed', () => {
    const pinned = readArtifact(join(__dirname, '../../scripts/libmpv-artifact.json'));
    expect(pinned.sha256).toBe('dce3508ee0e3ce68eaad794059ebb819fc06c184239749d7f0abebc636df0734');
    expect(pinned.size).toBe(29291507);
    expect(pinned.fileName).toBe('mpv-dev-lgpl-x86_64-20261130-git-6a98198312.7z');
    expect(pinned.url).toBe(
      `https://github.com/zhongfly/mpv-winbuild/releases/download/2026-11-30-6a98198312/${pinned.fileName}`,
    );
    expect(pinned.library).toBe('libmpv-2.dll');
  });

  it('downloads, verifies and copies only the library', async () => {
    await fetchLibmpv({ artifact, cache, dest, download, extract });

    expect(download).toHaveBeenCalledTimes(1);
    expect(readdirSync(cache)).toEqual(['mpv.7z']);
    expect(readdirSync(dest).sort()).toEqual(['SOURCE.txt', 'libmpv-2.dll']);
    expect(readFileSync(join(dest, 'SOURCE.txt'), 'utf8')).toContain(artifact.sha256);
  });

  it('reuses a verified cached copy', async () => {
    await fetchLibmpv({ artifact, cache, dest, download, extract });
    await fetchLibmpv({ artifact, cache, dest, download, extract });

    expect(download).toHaveBeenCalledTimes(1);
  });

  it('rejects a download with another hash and keeps nothing', async () => {
    const tampered = vi.fn(async (_url: string, target: string) => {
      writeFileSync(target, Buffer.from('pinned archive bytez'));
    });

    await expect(fetchLibmpv({ artifact, cache, dest, download: tampered, extract })).rejects.toThrow(
      /SHA-256/,
    );
    expect(extract).not.toHaveBeenCalled();
    expect(readdirSync(cache)).toEqual([]);
    expect(existsSync(dest)).toBe(false);
  });

  it('rejects a changed cached copy without extracting or replacing it', async () => {
    await fetchLibmpv({ artifact, cache, dest, download, extract });
    writeFileSync(join(cache, 'mpv.7z'), 'changed');
    download.mockClear();
    extract.mockClear();

    await expect(fetchLibmpv({ artifact, cache, dest, download, extract })).rejects.toThrow(/mpv\.7z/);
    expect(download).not.toHaveBeenCalled();
    expect(extract).not.toHaveBeenCalled();
    expect(readFileSync(join(cache, 'mpv.7z'), 'utf8')).toBe('changed');
  });

  it('fails when the archive does not contain the library', async () => {
    const empty = vi.fn(async () => undefined);

    await expect(fetchLibmpv({ artifact, cache, dest, download, extract: empty })).rejects.toThrow(
      /libmpv-2\.dll/,
    );
  });

  it('keeps its own cache outside the repository', () => {
    expect(cacheDirectory({ LUX_BUILD_CACHE: '/elsewhere' }, 'linux', '/home/a')).toBe('/elsewhere');
    expect(cacheDirectory({}, 'linux', '/home/a')).toBe(join('/home/a', '.cache', 'lux-iptv', 'build-cache'));
    expect(cacheDirectory({ LOCALAPPDATA: '/local' }, 'win32', '/home/a')).toBe(
      join('/local', 'lux-iptv', 'build-cache'),
    );
  });
});
