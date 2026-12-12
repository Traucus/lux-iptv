import { describe, it, expect } from 'vitest';
import { TmdbQueue } from '../../../../src/main/services/tmdb/queue';
import { TmdbAuthError, TmdbRateLimitError } from '../../../../src/main/services/tmdb/client';
import { fakeClock } from './helpers';

function deferred() {
  let resolve: () => void = () => undefined;
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

const tick = () => new Promise((resolve) => setImmediate(resolve));

describe('TmdbQueue', () => {
  it('runs at most 4 jobs at once and deduplicates by key', async () => {
    const queue = new TmdbQueue({ clock: fakeClock() });
    const gates = Array.from({ length: 6 }, deferred);
    let started = 0;
    const done = gates.map((gate, i) =>
      queue.enqueue(`k${i}`, 'visible', async () => {
        started++;
        await gate.promise;
      }),
    );
    let duplicateRan = false;
    void queue.enqueue('k0', 'visible', async () => {
      duplicateRan = true;
    });
    await tick();
    expect(started).toBe(4);
    expect(queue.running).toBe(4);
    gates.forEach((g) => g.resolve());
    await Promise.all(done);
    expect(started).toBe(6);
    expect(duplicateRan).toBe(false);
  });

  it('serves visible jobs before background ones and promotes a background job', async () => {
    const queue = new TmdbQueue({ concurrency: 1, clock: fakeClock() });
    const order: string[] = [];
    const gate = deferred();
    void queue.enqueue('first', 'visible', () => gate.promise);
    const jobs = [
      queue.enqueue('bg1', 'background', async () => void order.push('bg1')),
      queue.enqueue('bg2', 'background', async () => void order.push('bg2')),
      queue.enqueue('vis', 'visible', async () => void order.push('vis')),
      queue.enqueue('bg2', 'visible', async () => void order.push('dup')),
    ];
    gate.resolve();
    await Promise.all(jobs);
    expect(order).toEqual(['vis', 'bg2', 'bg1']);
  });

  it('stops on 401 without hanging callers and runs again after restart', async () => {
    const queue = new TmdbQueue({ clock: fakeClock() });
    let authFails = true;
    let ran = 0;
    const job = async () => {
      if (authFails) throw new TmdbAuthError();
      ran++;
    };
    await queue.enqueue('a', 'visible', job);
    expect(queue.isStopped).toBe(true);
    await queue.enqueue('b', 'visible', job);
    expect(queue.pending).toBe(2);
    authFails = false;
    queue.restart();
    for (let i = 0; i < 5; i++) await tick();
    expect(ran).toBe(2);
  });

  it('a background job re-checks the Retry-After window after its delay', async () => {
    const clock = fakeClock();
    const queue = new TmdbQueue({ clock, backgroundDelayMs: 100 });
    const start = clock.now();
    const runs: Array<{ key: string; at: number }> = [];
    let limited = true;
    const done = [
      queue.enqueue('vis', 'visible', async () => {
        runs.push({ key: 'vis', at: clock.now() });
        if (limited) {
          limited = false;
          throw new TmdbRateLimitError(3);
        }
      }),
      queue.enqueue('bg', 'background', async () => void runs.push({ key: 'bg', at: clock.now() })),
    ];
    await Promise.all(done);
    const bg = runs.find((r) => r.key === 'bg');
    expect((bg?.at ?? 0) - start).toBeGreaterThanOrEqual(3000);
    expect(runs.filter((r) => r.key === 'vis')).toHaveLength(2);
  });

  it('pause holds new jobs until resume', async () => {
    const queue = new TmdbQueue({ clock: fakeClock() });
    queue.pause();
    let ran = false;
    const done = queue.enqueue('a', 'visible', async () => {
      ran = true;
    });
    await tick();
    expect(ran).toBe(false);
    queue.resume();
    await done;
    expect(ran).toBe(true);
  });
});
