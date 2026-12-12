import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import type { IpcMain } from 'electron';
import { initSqlJsModule, type SqlJsCompatDb } from '../../src/main/db/sqljs-adapter.js';
import { registerCatalogHandlers } from '../../src/main/ipc/handlers/catalog';
import type { TmdbService } from '../../src/main/services/tmdb/service';
import type { CatalogRelatedOutput } from '../../src/shared/types/ipc';
import { fakeFetch, makeService, migratedCatalog } from '../unit/main/tmdb/helpers';

type Handler = (event: unknown, input?: unknown) => Promise<unknown>;

const ACCION = 28;
const DRAMA = 18;
const COMEDIA = 35;

const summary = (tmdbId: number, genreIds: number[]) => ({
  tmdbId,
  title: 't',
  overview: 'o',
  posterPath: '/p.jpg',
  backdropPath: null,
  voteAverage: 5,
  releaseYear: 2000,
  genreIds,
});

describe('catalog:related', () => {
  let db: SqlJsCompatDb;
  let service: TmdbService;
  let handlers: Record<string, Handler>;

  const idOf = (table: string, name: string): number =>
    Number(db.prepare(`SELECT id FROM ${table} WHERE name = ?`).get(name)?.id);
  const related = async (input: Record<string, unknown>) =>
    (await handlers['catalog:related']?.({}, input)) as { data: CatalogRelatedOutput };
  const names = (out: { data: CatalogRelatedOutput }) => out.data.items.map((i) => i.name);

  beforeAll(async () => {
    await initSqlJsModule();
  });

  beforeEach(() => {
    db = migratedCatalog();
    db.exec(`
      INSERT INTO vod_movies (name, url, group_title, provider_added_at, added_at) VALUES
        ('A', 'a', 'Cine', 100, 1),
        ('C', 'c', 'Cine', 500, 1),
        ('B', 'b', 'Cine', 200, 1),
        ('A 4K', 'a4', 'Cine', 50, 1),
        ('D', 'd', 'Cine', 900, 1),
        ('E', 'e', 'Cine', 300, 1),
        ('Nueva', 'n1', 'Estrenos', 10, 1),
        ('Estreno viejo', 'n2', 'Estrenos', 5, 1),
        ('Estreno nuevo', 'n3', 'Estrenos', 20, 1),
        ('Solo', 's', 'Vacía', 1, 1);`);
    ({ service } = makeService({ fetch: fakeFetch(() => ({ status: 500 })), catalogDb: db, hasKey: () => false }));
    service.cache.putMatch('movie', 'A', summary(1, [ACCION, DRAMA]));
    service.cache.putMatch('movie', 'B', summary(2, [ACCION, DRAMA]));
    service.cache.putMatch('movie', 'C', summary(3, [ACCION]));
    service.cache.putMatch('movie', 'D', summary(4, [COMEDIA]));
    service.cache.putMatch('movie', 'E', summary(5, [DRAMA]));
    // Same TMDB title under another name: it is "itself".
    service.cache.putMatch('movie', 'A 4K', summary(1, [ACCION, DRAMA]));
    handlers = {};
    const ipc = { handle: (channel: string, fn: Handler) => void (handlers[channel] = fn) } as unknown as IpcMain;
    registerCatalogHandlers(ipc, { db, enricher: service });
  });

  it('shared genres: more shared first, then most recent; the title itself is excluded', async () => {
    const out = await related({ type: 'movie', id: idOf('vod_movies', 'A') });
    expect(out.data.basis).toBe('genre');
    // B shares 2; C (added 500) and E (added 300) share 1; D shares none.
    expect(names(out)).toEqual(['B', 'C', 'E']);
    expect(out.data.items[0]).toMatchObject({ enrichmentStatus: 'enriched', genres: ['Acción', 'Drama'] });
  });

  it('respects the limit', async () => {
    expect(names(await related({ type: 'movie', id: idOf('vod_movies', 'A'), limit: 2 }))).toEqual(['B', 'C']);
  });

  it('without TMDB genres: same provider category, most recent first', async () => {
    const out = await related({ type: 'movie', id: idOf('vod_movies', 'Nueva') });
    expect(out.data.basis).toBe('group');
    expect(names(out)).toEqual(['Estreno nuevo', 'Estreno viejo']);
  });

  it('nothing related gives basis none', async () => {
    const lonely = await related({ type: 'movie', id: idOf('vod_movies', 'Solo') });
    expect(lonely.data).toEqual({ items: [], basis: 'none' });
    // D's genre (Comedia) is not shared with anyone.
    expect((await related({ type: 'movie', id: idOf('vod_movies', 'D') })).data).toEqual({ items: [], basis: 'none' });
  });

  it('series: one card per show, never the open show', async () => {
    db.exec(`
      INSERT INTO series (name, url, group_title, provider_added_at, added_at) VALUES
        ('Dark - S01E01 - Secretos', 's1', 'Series', 100, 1),
        ('Dark - S01E02 - Mentiras', 's2', 'Series', 150, 1),
        ('Lost - S01E01 - Piloto', 's3', 'Series', 200, 1),
        ('Lost - S01E02 - Piloto 2', 's4', 'Series', 300, 1),
        ('Ozark', 's5', 'Series', 50, 1);`);
    service.cache.putMatch('series', 'Dark', summary(10, [DRAMA, 9648]));
    service.cache.putMatch('series', 'Lost', summary(11, [DRAMA, 9648]));
    service.cache.putMatch('series', 'Ozark', summary(12, [DRAMA]));
    const out = await related({ type: 'series', id: idOf('series', 'Dark - S01E01 - Secretos') });
    expect(out.data.basis).toBe('genre');
    expect(names(out)).toEqual(['Lost', 'Ozark']);
    // The newest row stands for the show, like catalog:list.
    expect(out.data.items[0]?.providerAddedAt).toBe(300);

    const byGroup = await related({ type: 'series', id: idOf('series', 'Ozark') });
    expect(names(byGroup)).toEqual(['Lost', 'Dark']);
  });

  it('series: the same show in two categories is one card', async () => {
    db.exec(`
      INSERT INTO series (name, url, group_title, provider_added_at, added_at) VALUES
        ('Dark - S01E01 - Secretos', 's1', 'Series', 100, 1),
        ('Lost - S01E01 - Piloto', 's3', 'Series', 200, 1),
        ('Lost - S01E02 - Piloto 2', 's4', 'Series 4K', 300, 1),
        ('Lost', 's5', 'Drama', 250, 1);`);
    service.cache.putMatch('series', 'Dark', summary(10, [DRAMA]));
    service.cache.putMatch('series', 'Lost', summary(11, [DRAMA]));
    const out = await related({ type: 'series', id: idOf('series', 'Dark - S01E01 - Secretos') });
    expect(names(out)).toEqual(['Lost']);
    expect(out.data.items[0]?.providerAddedAt).toBe(300);
  });

  it('movies: the same film in two categories is one card, the most recently added row', async () => {
    db.exec(`
      INSERT INTO vod_movies (name, url, group_title, provider_added_at, added_at) VALUES
        ('B', 'b2', 'Cine 4K', 700, 1),
        ('B ', 'b3', 'Estrenos', 650, 1),
        ('D', 'd2', 'Estrenos', 1000, 1);`);
    const out = await related({ type: 'movie', id: idOf('vod_movies', 'A') });
    expect(names(out)).toEqual(['B', 'C', 'E']);
    expect(out.data.items[0]?.providerAddedAt).toBe(700);
    // The category fallback only sees its own category: "D" there, once.
    const byGroup = await related({ type: 'movie', id: idOf('vod_movies', 'Nueva') });
    expect(names(byGroup)).toEqual(['D', 'B ', 'Estreno nuevo', 'Estreno viejo']);
  });

  it('category fallback pages past repeated rows until it has the limit', async () => {
    const rows = Array.from({ length: 30 }, (_, i) => `('Repe', 'r${i}', 'Estrenos', ${100 + i}, 1)`);
    db.exec(`INSERT INTO vod_movies (name, url, group_title, provider_added_at, added_at) VALUES ${rows.join(', ')};`);
    const out = await related({ type: 'movie', id: idOf('vod_movies', 'Nueva'), limit: 2 });
    // limit 2 reads pages of 10: page one is all "Repe", page four reaches the rest.
    expect(names(out)).toEqual(['Repe', 'Estreno nuevo']);
  });

  it('genre matches read only the candidate rows, through the name index', async () => {
    db.exec(`
      WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < 20000)
      INSERT INTO vod_movies (name, url, group_title, provider_added_at, added_at)
      SELECT 'Relleno ' || i, 'f' || i, 'Cine', i, 1 FROM n;`);
    let rowsRead = 0;
    const sqls: string[] = [];
    const prepare = db.prepare.bind(db);
    vi.spyOn(db, 'prepare').mockImplementation((sql: string) => {
      sqls.push(sql);
      const statement = prepare(sql);
      const all = statement.all.bind(statement);
      statement.all = (...params: unknown[]) => {
        const rows = all(...params);
        rowsRead += rows.length;
        return rows;
      };
      return statement;
    });
    expect(names(await related({ type: 'movie', id: idOf('vod_movies', 'A') }))).toEqual(['B', 'C', 'E']);
    expect(rowsRead).toBeLessThan(20);
    vi.restoreAllMocks();

    const candidates = sqls.find((sql) => sql.includes('json_each(?) AS j'));
    expect(candidates).toBeDefined();
    const plan = db.prepare(`EXPLAIN QUERY PLAN ${candidates}`).all('["B","C"]').map((r) => String(r.detail));
    expect(plan.some((detail) => /INDEX vod_name_idx \(name>\? AND name<\?\)/.test(detail))).toBe(true);
  });

  it('rejects invalid input and unknown ids', async () => {
    for (const bad of [{ type: 'live', id: 1 }, { type: 'movie', id: 0 }, { type: 'movie', id: 1, limit: 41 }]) {
      expect(await handlers['catalog:related']?.({}, bad)).toEqual(
        expect.objectContaining({ error: expect.objectContaining({ code: 'INVALID_INPUT' }) }),
      );
    }
    expect(await handlers['catalog:related']?.({}, { type: 'movie', id: 9999 })).toEqual(
      expect.objectContaining({ error: expect.objectContaining({ code: 'NOT_FOUND' }) }),
    );
  });

  it('without the TMDB service it falls back to the category', async () => {
    const plain: Record<string, Handler> = {};
    const ipc = { handle: (channel: string, fn: Handler) => void (plain[channel] = fn) } as unknown as IpcMain;
    registerCatalogHandlers(ipc, { db });
    const out = (await plain['catalog:related']?.({}, { type: 'movie', id: idOf('vod_movies', 'A') })) as {
      data: CatalogRelatedOutput;
    };
    expect(out.data.basis).toBe('group');
    // Without TMDB, "A 4K" is only known as another name, so it counts as a different title.
    expect(out.data.items.map((i) => i.name)).toEqual(['D', 'C', 'E', 'B', 'A 4K']);
  });
});
