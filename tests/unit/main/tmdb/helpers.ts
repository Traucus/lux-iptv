import { join } from 'node:path';
import { createSqlJsDb, type SqlJsCompatDb } from '../../../../src/main/db/sqljs-adapter';
import { loadMigrations, migrate } from '../../../../src/main/db/migrate';
import { LibraryDb } from '../../../../src/main/db/library';
import type { FetchLike } from '../../../../src/main/services/tmdb/client';
import { TmdbService } from '../../../../src/main/services/tmdb/service';
import type { QueueClock } from '../../../../src/main/services/tmdb/queue';

const MIGRATIONS_DIR = join(__dirname, '../../../../src/main/db/migrations');

export type FakeResponse = { status?: number; body?: unknown; headers?: Record<string, string> } | Error;

export type FakeFetch = FetchLike & { calls: Array<{ url: URL; at: number }> };

/** Routes each request to `route`; records URL and clock time of every call. */
export function fakeFetch(route: (url: URL) => FakeResponse, clock?: QueueClock): FakeFetch {
  const calls: Array<{ url: URL; at: number }> = [];
  const fn = (async (raw: string) => {
    const url = new URL(raw);
    calls.push({ url, at: clock ? clock.now() : Date.now() });
    const res = route(url);
    if (res instanceof Error) throw res;
    const status = res.status ?? 200;
    const headers = res.headers ?? {};
    return {
      ok: status >= 200 && status < 300,
      status,
      headers: { get: (name: string) => headers[name.toLowerCase()] ?? null },
      json: async () => res.body ?? {},
    };
  }) as FakeFetch;
  fn.calls = calls;
  return fn;
}

/** Clock whose sleep advances time instantly. */
export function fakeClock(start = 1_000_000): QueueClock & { sleeps: number[]; advance(ms: number): void } {
  let now = start;
  const sleeps: number[] = [];
  return {
    sleeps,
    now: () => now,
    sleep: async (ms: number) => {
      sleeps.push(ms);
      now += ms;
    },
    advance: (ms: number) => {
      now += ms;
    },
  };
}

export function migratedCatalog(): SqlJsCompatDb {
  const db = createSqlJsDb(':memory:');
  migrate(db, loadMigrations(MIGRATIONS_DIR));
  return db;
}

export function memoryLibrary(): LibraryDb {
  return new LibraryDb(createSqlJsDb(':memory:'), { setTimer: () => 1, clearTimer: () => undefined });
}

export function makeService(opts: {
  fetch: FetchLike;
  clock?: QueueClock;
  catalogDb?: SqlJsCompatDb;
  library?: LibraryDb;
  hasKey?: () => boolean;
  getKey?: () => Promise<string | null>;
}) {
  const library = opts.library ?? memoryLibrary();
  const catalogDb = opts.catalogDb ?? migratedCatalog();
  const keySource = {
    hasTmdbKey: opts.hasKey ?? (() => true),
    getTmdbKeyPlain: opts.getKey ?? (async () => 'test-key'),
  };
  const service = new TmdbService({
    library,
    catalogDb,
    keySource,
    fetchImpl: opts.fetch,
    clock: opts.clock,
    backgroundDelayMs: 0,
    ensureTimeoutMs: 2000,
  });
  return { service, library, catalogDb, keySource };
}

/** Waits until the service queue has nothing pending or running. */
export async function idle(service: TmdbService): Promise<void> {
  for (let i = 0; i < 200; i++) {
    await new Promise((resolve) => setImmediate(resolve));
    const s = service.status();
    if (s.queueLength === 0 && !s.isRunning) return;
  }
  throw new Error('queue did not drain');
}

/** Search answer with one result per call. */
export function searchBody(results: Array<Record<string, unknown>>) {
  return { body: { results } };
}
