// @vitest-environment happy-dom
/**
 * The player's position writer against `lux-playback` (fake-indexeddb):
 * opening a title marked as watched and leaving keeps the mark; a pending
 * write never lands after the player is gone; a real rewatch replaces the
 * mark; unmarked rows keep the resume behaviour.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import 'fake-indexeddb/auto';

type Resume = typeof import('../../../src/renderer/db/playback-resume');
type Throttler = typeof import('../../../src/renderer/db/position-throttler');

async function fresh(): Promise<{ resume: Resume; throttler: Throttler }> {
  vi.resetModules();
  const resume = await import('../../../src/renderer/db/playback-resume');
  const throttler = await import('../../../src/renderer/db/position-throttler');
  return { resume, throttler };
}

/** Lets fake-indexeddb (setImmediate) finish the writes in flight. */
async function settle(): Promise<void> {
  for (let i = 0; i < 20; i += 1) await new Promise<void>((resolve) => setImmediate(resolve));
}

/** One position report per second, as the player polls. */
function play(writer: ReturnType<Throttler['createPositionThrottler']>, id: number, from: number, seconds: number): void {
  for (let s = 0; s <= seconds; s += 1) writer.throttle('movie', id, from + s, 6000);
}

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('createPositionThrottler', () => {
  it('opening a marked title and leaving after a second keeps the mark', async () => {
    const { resume, throttler } = await fresh();
    await resume.markWatched('movie', 1, true);
    const marked = await resume.getPosition('movie', 1);

    const writer = throttler.createPositionThrottler();
    play(writer, 1, 1, 1);
    await writer.leave();
    // The timer was cancelled: nothing lands after the player is gone.
    vi.advanceTimersByTime(10_000);
    await settle();
    expect(await resume.getPosition('movie', 1)).toEqual(marked);
  });

  it('the throttled write during a short peek does not erase the mark either', async () => {
    const { resume, throttler } = await fresh();
    await resume.markWatched('movie', 1, true);
    const writer = throttler.createPositionThrottler();
    play(writer, 1, 1, 6);
    vi.advanceTimersByTime(throttler.THROTTLE_MS);
    await settle();
    expect((await resume.getPosition('movie', 1))?.watched).toBe(true);
  });

  it('a minute of real playback replaces the mark with the position', async () => {
    const { resume, throttler } = await fresh();
    await resume.markWatched('movie', 1, true);
    const writer = throttler.createPositionThrottler();
    play(writer, 1, 0, 70);
    await writer.leave();
    const row = await resume.getPosition('movie', 1);
    expect(row?.watched).toBeUndefined();
    expect(row?.position).toBe(70);
  });

  it('seeking does not count as playback', async () => {
    const { resume, throttler } = await fresh();
    await resume.markWatched('movie', 1, true);
    const writer = throttler.createPositionThrottler();
    writer.throttle('movie', 1, 0, 6000);
    writer.throttle('movie', 1, 2000, 6000);
    writer.throttle('movie', 1, 4000, 6000);
    await writer.leave();
    expect((await resume.getPosition('movie', 1))?.watched).toBe(true);
  });

  it('unmarked rows: the throttled write and the write on leave save the position', async () => {
    const { resume, throttler } = await fresh();
    const writer = throttler.createPositionThrottler();
    play(writer, 2, 100, 5);
    vi.advanceTimersByTime(throttler.THROTTLE_MS);
    await settle();
    expect((await resume.getPosition('movie', 2))?.position).toBe(105);

    play(writer, 2, 106, 20);
    await writer.leave();
    expect((await resume.getPosition('movie', 2))?.position).toBe(126);
  });

  it('leaving right after opening writes nothing; flush always writes', async () => {
    const { resume, throttler } = await fresh();
    const writer = throttler.createPositionThrottler();
    play(writer, 3, 500, 2);
    await writer.leave();
    expect(await resume.getPosition('movie', 3)).toBeNull();

    play(writer, 3, 503, 1);
    await writer.flush();
    expect((await resume.getPosition('movie', 3))?.position).toBe(504);
    await writer.flush();
    await writer.leave();
  });

  it('switching titles writes the previous one; cancel drops the pending write', async () => {
    const { resume, throttler } = await fresh();
    const writer = throttler.createPositionThrottler();
    writer.throttle('episode', 10, 300, 1500);
    writer.throttle('episode', 11, 5, 1500);
    await settle();
    expect((await resume.getPosition('episode', 10))?.position).toBe(300);
    writer.cancel();
    vi.advanceTimersByTime(throttler.THROTTLE_MS);
    await settle();
    expect(await resume.getPosition('episode', 11)).toBeNull();
  });

  it('a failed write is reported, not thrown', async () => {
    vi.resetModules();
    vi.doMock('../../../src/renderer/db/playback-resume', () => ({
      setPosition: vi.fn().mockRejectedValue(new Error('disk')),
    }));
    const { createPositionThrottler } = await import('../../../src/renderer/db/position-throttler');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const writer = createPositionThrottler();
    writer.throttle('movie', 1, 100, 6000);
    await expect(writer.flush()).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
    vi.doUnmock('../../../src/renderer/db/playback-resume');
  });
});
