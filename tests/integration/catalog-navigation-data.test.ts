import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { http, HttpResponse } from 'msw';
import { setupServer } from 'msw/node';
import { createSqlJsDb, initSqlJsModule, type SqlJsCompatDb } from '../../src/main/db/sqljs-adapter.js';
import { loadDownMigrations, loadMigrations, migrate } from '../../src/main/db/migrate';
import { backfillDerivedColumns } from '../../src/main/ipc/handlers/catalog/derive';
import { processM3UEntries } from '../../src/main/workers/ingest-worker/persist';
import { fetchXtreamLive, fetchXtreamSeries, fetchXtreamVod } from '../../src/main/services/xtream-client';
import { parseProviderDate, parseProviderYear } from '../../src/main/services/xtream-client/provider-fields';
import type { M3UEntry } from '../../src/main/services/m3u-client';

const MIGRATIONS_DIR = join(__dirname, '../../src/main/db/migrations');
const NAV_COLUMNS = ['provider_added_at', 'title_year', 'quality', 'search_name', 'derived'];

function columns(db: SqlJsCompatDb, table: string): string[] {
  return db.prepare(`PRAGMA table_info(${table})`).all().map((c) => String(c.name));
}

function migratedDb(upTo?: number): SqlJsCompatDb {
  const db = createSqlJsDb(':memory:');
  const ups = loadMigrations(MIGRATIONS_DIR).filter((m) => upTo === undefined || m.version <= upTo);
  migrate(db, ups);
  return db;
}

function entry(overrides: Partial<M3UEntry>): M3UEntry {
  return {
    name: 'X',
    url: 'http://p/x',
    groupTitle: 'G',
    tvgId: null,
    tvgLogo: null,
    http: null,
    mediaFormat: 'unknown',
    containerExtension: '',
    directSource: '',
    ...overrides,
  };
}

beforeAll(async () => {
  await initSqlJsModule();
});

describe('migration 0005', () => {
  it('adds the four columns to live, movies and series, and its down drops only them', () => {
    const db = migratedDb();
    const version0005 = loadMigrations(MIGRATIONS_DIR).find((m) => m.file.startsWith('0005_'));
    expect(version0005?.version).toBe(6);
    for (const table of ['live_channels', 'vod_movies', 'series']) {
      expect(columns(db, table)).toEqual(expect.arrayContaining(NAV_COLUMNS));
    }
    expect(columns(db, 'episodes')).not.toContain('provider_added_at');
    const before = Object.fromEntries(
      ['live_channels', 'vod_movies', 'series'].map((t) => [t, columns(db, t)]),
    );

    const down = loadDownMigrations(MIGRATIONS_DIR).filter((m) => m.version === 6);
    expect(down).toHaveLength(1);
    migrate(db, down, { direction: 'down' });
    for (const table of ['live_channels', 'vod_movies', 'series']) {
      expect(columns(db, table)).toEqual(before[table]?.filter((c) => !NAV_COLUMNS.includes(c)));
    }
    const versions = db.prepare('SELECT version FROM schema_version').all().map((r) => r.version);
    expect(versions).not.toContain(6);
  });
});

describe('startup backfill', () => {
  it('computes title_year and quality for rows imported before 0005 and marks them derived', () => {
    const db = migratedDb(5);
    db.exec(`
      INSERT INTO vod_movies (name, url, year, added_at) VALUES ('Ad Astra (2019) 4K', 'u1', NULL, 1);
      INSERT INTO vod_movies (name, url, year, added_at) VALUES ('2012', 'u2', NULL, 1);
      INSERT INTO vod_movies (name, url, year, added_at) VALUES ('Dune 2021 FHD', 'u3', 2020, 1);
      INSERT INTO live_channels (name, url, added_at) VALUES ('AR | AMERICA TV *HQ', 'l1', 1);
      INSERT INTO series (name, url, added_at) VALUES ('Dark (2017)', 's1', 1);
    `);
    migrate(db, loadMigrations(MIGRATIONS_DIR));

    expect(backfillDerivedColumns(db)).toBe(5);
    const movies = db.prepare('SELECT url, title_year, quality, derived FROM vod_movies ORDER BY url').all();
    expect(movies).toEqual([
      { url: 'u1', title_year: 2019, quality: '4K', derived: 1 },
      { url: 'u2', title_year: null, quality: null, derived: 1 },
      // The provider year wins over the name.
      { url: 'u3', title_year: 2020, quality: 'FHD', derived: 1 },
    ]);
    expect(db.prepare('SELECT quality, derived FROM live_channels').get()).toEqual({ quality: 'HQ', derived: 1 });
    expect(db.prepare('SELECT title_year, search_name FROM series').get()).toEqual({
      title_year: 2017,
      search_name: 'dark (2017)',
    });
    expect(backfillDerivedColumns(db)).toBe(0);
  });

  it('the flushed file has the new columns for the ingest thread', () => {
    const dir = mkdtempSync(join(tmpdir(), 'lux-nav-'));
    try {
      const path = join(dir, 'catalog.db');
      const main = createSqlJsDb(path);
      migrate(main, loadMigrations(MIGRATIONS_DIR));
      backfillDerivedColumns(main);
      main.flush();
      // The worker opens the file on its own.
      const worker = createSqlJsDb(path);
      processM3UEntries(worker, [entry({ name: 'Movie A', url: 'http://p/movie/u/p/1.mkv', providerAddedAt: 1733875200 })]);
      expect(worker.prepare('SELECT provider_added_at FROM vod_movies').get()).toEqual({ provider_added_at: 1733875200 });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('ingest persistence', () => {
  it('writes provider date, year and quality, and updates them on upsert', () => {
    const db = migratedDb();
    processM3UEntries(db, [
      entry({ name: 'Ad Astra (2019) 4K', url: 'http://p/movie/u/p/1.mkv', providerAddedAt: 1733875200 }),
      entry({ name: 'Canal *FHD', url: 'http://p/live/u/p/2.ts', providerAddedAt: null }),
      entry({ name: 'Dark', url: 'http://p/series/u/p/3.m3u8', providerAddedAt: 1700000000, providerYear: 2017 }),
    ]);
    expect(db.prepare('SELECT provider_added_at, title_year, quality, derived FROM vod_movies').get()).toEqual({
      provider_added_at: 1733875200,
      title_year: 2019,
      quality: '4K',
      derived: 1,
    });
    expect(db.prepare('SELECT provider_added_at, quality FROM live_channels').get()).toEqual({
      provider_added_at: null,
      quality: 'FHD',
    });
    expect(db.prepare('SELECT provider_added_at, title_year, year FROM series').get()).toEqual({
      provider_added_at: 1700000000,
      title_year: 2017,
      year: 2017,
    });

    processM3UEntries(db, [entry({ name: 'Ad Astra (2019) 4K', url: 'http://p/movie/u/p/1.mkv', providerAddedAt: 1733900000 })]);
    expect(db.prepare('SELECT COUNT(*) AS c, MAX(provider_added_at) AS p FROM vod_movies').get()).toEqual({
      c: 1,
      p: 1733900000,
    });
  });
});

describe('Xtream provider fields', () => {
  it.each([
    ['1733875200', 1733875200],
    [1733875200, 1733875200],
    ['', null],
    ['abc', null],
    ['0', null],
    ['-5', null],
    ['12.5', null],
    [null, null],
    [undefined, null],
  ])('parseProviderDate(%s) -> %s', (value, expected) => {
    expect(parseProviderDate(value)).toBe(expected);
  });

  it.each([
    ['2019', 2019],
    [2019, 2019],
    ['2019-05-01', 2019],
    ['', null],
    ['19', null],
    ['1850', null],
  ])('parseProviderYear(%s) -> %s', (value, expected) => {
    expect(parseProviderYear(value)).toBe(expected);
  });
});

describe('Xtream catalogs keep the provider date', () => {
  const server = setupServer();
  const creds = { server: 'https://xtream.example.com', username: 'u', password: 'p' };
  beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());

  function respond(byAction: Record<string, unknown>): void {
    server.use(
      http.get(`${creds.server}/player_api.php`, ({ request }) => {
        const action = new URL(request.url).searchParams.get('action') ?? '';
        return HttpResponse.json(byAction[action] ?? []);
      }),
    );
  }

  it('maps `added` for live and VOD and `last_modified` for series', async () => {
    respond({
      get_live_streams: [{ name: 'Canal', stream_id: 1, category_id: '1', added: '1733875200', stream_icon: '' }],
      get_vod_streams: [
        { name: 'Movie', stream_id: 2, category_id: '1', added: 'nope', container_extension: 'mkv', stream_icon: '' },
      ],
      get_series: [{ name: 'Show', series_id: 3, category_id: '1', last_modified: '1700000000', releaseDate: '2017-12-01' }],
    });
    const [live] = await fetchXtreamLive(creds);
    const [vod] = await fetchXtreamVod(creds);
    const [series] = await fetchXtreamSeries(creds);
    expect(live?.providerAddedAt).toBe(1733875200);
    expect(vod?.providerAddedAt).toBeNull();
    expect(series?.providerAddedAt).toBe(1700000000);
    expect(series?.providerYear).toBe(2017);
  });
});
