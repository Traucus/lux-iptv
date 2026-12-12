// @vitest-environment happy-dom
/**
 * Watched marks in `lux-playback` (fichas v2): stored on the position row
 * under the same `${type}:${id}` key; unmarking deletes the row (mark and
 * position); bulk marks get growing `updatedAt` in the given order; rows
 * written before marks existed (database version 1, no `watched` field)
 * keep working.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import 'fake-indexeddb/auto';

import { continueTarget } from '../../../src/renderer/features/detail/continue-target';
import type { Episode } from '../../../src/shared/types/ipc';

type Resume = typeof import('../../../src/renderer/db/playback-resume');

function episode(id: number, season: number, number: number): Episode {
  return { id, seriesId: 1, name: `E${number}`, url: '', season, episode: number, cover: null, addedAt: 0 };
}

async function freshModule(): Promise<Resume> {
  vi.resetModules();
  return import('../../../src/renderer/db/playback-resume');
}

/** Writes rows the way the app did before marks existed (version 1, no `watched`). */
async function seedVersion1(rows: Array<{ id: string; position: number; duration: number; updatedAt: number }>): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.open('lux-playback', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('positions', { keyPath: 'id' });
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction('positions', 'readwrite');
      for (const row of rows) tx.objectStore('positions').put(row);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => reject(tx.error);
    };
  });
}

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
});

describe('markWatched', () => {
  it('keeps rows from before the marks and marks an existing position as finished', async () => {
    await seedVersion1([
      { id: 'movie:1', position: 600, duration: 6000, updatedAt: 1 },
      { id: 'episode:7', position: 100, duration: 1500, updatedAt: 2 },
    ]);
    const resume = await freshModule();
    expect((await resume.listPositions()).map((row) => row.id)).toEqual(['episode:7', 'movie:1']);

    await resume.markWatched('movie', 1, true);
    const movie = await resume.getPosition('movie', 1);
    expect(movie).toMatchObject({ id: 'movie:1', watched: true, position: 6000, duration: 6000 });
    // The other row is untouched.
    expect(await resume.getPosition('episode', 7)).toEqual({ id: 'episode:7', position: 100, duration: 1500, updatedAt: 2 });
  });

  it('marks a title without a saved position', async () => {
    const resume = await freshModule();
    await resume.markWatched('episode', 3, true);
    expect(await resume.getPosition('episode', 3)).toMatchObject({ id: 'episode:3', position: 0, duration: 0, watched: true });
  });

  it('unmarking deletes the mark and the saved position', async () => {
    const resume = await freshModule();
    await resume.setPosition('episode', 3, 500, 1000);
    await resume.markWatched('episode', 3, true);
    await resume.markWatched('episode', 3, false);
    expect(await resume.getPosition('episode', 3)).toBeNull();
  });

  it('bulk marks grow updatedAt in the given order (last one is the most recent)', async () => {
    const resume = await freshModule();
    await resume.markWatchedMany(
      [
        { type: 'episode', id: 101 },
        { type: 'episode', id: 102 },
        { type: 'episode', id: 103 },
      ],
      true,
    );
    const rows = await resume.listPositions();
    expect(rows.map((row) => row.id)).toEqual(['episode:103', 'episode:102', 'episode:101']);
    expect(rows.every((row) => row.watched)).toBe(true);

    await resume.markWatchedMany([{ type: 'episode', id: 101 }, { type: 'episode', id: 103 }], false);
    expect((await resume.listPositions()).map((row) => row.id)).toEqual(['episode:102']);
    await resume.markWatchedMany([], true);
  });

  it('a player write after a minute of real playback replaces the mark (deliberate rewatch)', async () => {
    const resume = await freshModule();
    await resume.markWatched('movie', 9, true);
    await resume.setPosition('movie', 9, 90, 6000, { playedSeconds: 60 });
    const row = await resume.getPosition('movie', 9);
    expect(row?.watched).toBeUndefined();
    expect(row?.position).toBe(90);
  });

  it('a player write with little playback leaves a watched row untouched', async () => {
    const resume = await freshModule();
    await resume.setPosition('movie', 9, 3000, 6000);
    await resume.markWatched('movie', 9, true);
    const marked = await resume.getPosition('movie', 9);
    await resume.setPosition('movie', 9, 2, 6000, { playedSeconds: 1 });
    await resume.setPosition('movie', 9, 40, 6000);
    expect(await resume.getPosition('movie', 9)).toEqual(marked);
  });

  it('reaching 90 % replaces the mark with the position (it counts as watched anyway)', async () => {
    const resume = await freshModule();
    await resume.markWatched('movie', 9, true);
    await resume.setPosition('movie', 9, 5500, 6000, { playedSeconds: 5 });
    expect(await resume.getPosition('movie', 9)).toMatchObject({ position: 5500, duration: 6000 });
    expect((await resume.getPosition('movie', 9))?.watched).toBeUndefined();
  });

  it('rows without a mark keep the plain resume behaviour', async () => {
    const resume = await freshModule();
    await resume.setPosition('episode', 4, 300, 1500, { playedSeconds: 2 });
    expect(await resume.getPosition('episode', 4)).toMatchObject({ position: 300, duration: 1500 });
    await resume.setPosition('episode', 4, 20, 1500);
    expect(await resume.getPosition('episode', 4)).toMatchObject({ position: 20, duration: 1500 });
  });

  it('keepsWatchedMark: under a minute played and under 90 %', async () => {
    const { keepsWatchedMark } = await freshModule();
    expect(keepsWatchedMark(10, 1000, 0)).toBe(true);
    expect(keepsWatchedMark(899, 1000, 59)).toBe(true);
    expect(keepsWatchedMark(900, 1000, 0)).toBe(false);
    expect(keepsWatchedMark(10, 1000, 60)).toBe(false);
    expect(keepsWatchedMark(5000, 0, 0)).toBe(true);
  });

  it('Continuar: a single older mark keeps the episode in progress; a season mark moves on', async () => {
    const resume = await freshModule();
    const seasons = [1, 2, 3].map((seasonNumber) => ({
      seasonNumber,
      episodes: Array.from({ length: 20 }, (_, i) => episode(seasonNumber * 100 + i + 1, seasonNumber, i + 1)),
    }));
    const target = async (): Promise<string | undefined> => {
      const rows = await resume.listPositions();
      return continueTarget(seasons, new Map(rows.map((row) => [row.id, row])))?.label;
    };

    // In progress: S3E5. Ticking S1E2 alone must not take Continuar away.
    await resume.setPosition('episode', 305, 300, 1500);
    await resume.markWatchedMany([{ type: 'episode', id: 102 }], true, false);
    expect(await target()).toBe('Continuar T3 E5');
    // Also with the default (one key is a single mark).
    await resume.markWatchedMany([{ type: 'episode', id: 103 }], true);
    expect(await target()).toBe('Continuar T3 E5');

    // Marking the whole season 1 (bulk, in play order) moves on.
    await resume.markWatchedMany(
      seasons[0]!.episodes.map((ep) => ({ type: 'episode' as const, id: ep.id })),
      true,
      true,
    );
    expect(await target()).toBe('Siguiente: T2 E1');
  });

  it('a single mark keeps updatedAt (0 for a new row); a bulk mark moves it', async () => {
    const resume = await freshModule();
    await resume.setPosition('episode', 1, 100, 1000);
    const before = (await resume.getPosition('episode', 1))?.updatedAt;
    await resume.markWatched('episode', 1, true);
    expect((await resume.getPosition('episode', 1))?.updatedAt).toBe(before);
    await resume.markWatchedMany([{ type: 'episode', id: 2 }], true);
    expect((await resume.getPosition('episode', 2))?.updatedAt).toBe(0);
    await resume.markWatchedMany([{ type: 'episode', id: 3 }], true, true);
    expect((await resume.getPosition('episode', 3))?.updatedAt).toBeGreaterThan(0);
  });
});
