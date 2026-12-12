import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import type { IpcMain } from 'electron';
import { initSqlJsModule, type SqlJsCompatDb } from '../../src/main/db/sqljs-adapter.js';
import { registerCatalogHandlers } from '../../src/main/ipc/handlers/catalog';
import { processM3UEntries } from '../../src/main/workers/ingest-worker/persist';
import type { TmdbService } from '../../src/main/services/tmdb/service';
import type { M3UEntry } from '../../src/main/services/m3u-client';
import type { CatalogFacetsOutput, CatalogListOutput, EnrichedCatalogItem } from '../../src/shared/types/ipc';
import { fakeFetch, makeService, migratedCatalog } from '../unit/main/tmdb/helpers';

type Handler = (event: unknown, input?: unknown) => Promise<unknown>;

function entry(name: string, url: string, providerAddedAt: number | null = null): M3UEntry {
  return {
    name,
    url,
    groupTitle: url.includes('/live/') ? 'Canales' : 'Cine',
    tvgId: null,
    tvgLogo: null,
    http: null,
    mediaFormat: 'unknown',
    containerExtension: '',
    directSource: '',
    providerAddedAt,
  };
}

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

describe('catalog navigation reads', () => {
  let db: SqlJsCompatDb;
  let service: TmdbService;
  let handlers: Record<string, Handler>;

  const list = async (input: Record<string, unknown>) =>
    ((await handlers['catalog:list']?.({}, input)) as { data: CatalogListOutput }).data;
  const names = (out: CatalogListOutput) => out.items.map((i) => i.name);

  beforeAll(async () => {
    await initSqlJsModule();
  });

  beforeEach(() => {
    db = migratedCatalog();
    processM3UEntries(db, [
      entry('"Sr." (2022)', 'http://p/movie/u/p/1.mkv', 1600000000),
      entry('Ad Astra (2019) 4K', 'http://p/movie/u/p/2.mkv', 1733875200),
      entry('Coco (2017) FHD', 'http://p/movie/u/p/3.mkv', 1500000000),
      entry('Matrix', 'http://p/movie/u/p/4.mkv', null),
      entry('Zeta (2019)', 'http://p/movie/u/p/5.mkv', null),
      entry('AR | AMERICA TV *FHD', 'http://p/live/u/p/6.ts', 1),
      entry('AR | AMERICA TV *LQ', 'http://p/live/u/p/7.ts', 2),
    ]);
    ({ service } = makeService({ fetch: fakeFetch(() => ({ status: 500 })), catalogDb: db, hasKey: () => false }));
    service.cache.putMatch('movie', 'Ad Astra (2019) 4K', summary(1, [878, 18]));
    service.cache.putMatch('movie', 'Coco (2017) FHD', summary(2, [16, 10751]));
    service.cache.putNotFound('movie', 'Matrix');
    handlers = {};
    const ipc = { handle: (channel: string, fn: Handler) => void (handlers[channel] = fn) } as unknown as IpcMain;
    registerCatalogHandlers(ipc, { db, enricher: service });
  });

  it('default sort is by name, case-insensitive', async () => {
    expect(names(await list({ type: 'movie' }))).toEqual([
      '"Sr." (2022)',
      'Ad Astra (2019) 4K',
      'Coco (2017) FHD',
      'Matrix',
      'Zeta (2019)',
    ]);
  });

  it('recent: provider date desc, then rows without date by import order desc', async () => {
    expect(names(await list({ type: 'movie', sort: 'recent' }))).toEqual([
      'Ad Astra (2019) 4K',
      '"Sr." (2022)',
      'Coco (2017) FHD',
      'Zeta (2019)',
      'Matrix',
    ]);
  });

  it('year: newest first, unknown last', async () => {
    expect(names(await list({ type: 'movie', sort: 'year' }))).toEqual([
      '"Sr." (2022)',
      'Ad Astra (2019) 4K',
      'Zeta (2019)',
      'Coco (2017) FHD',
      'Matrix',
    ]);
  });

  it('filters by year, quality, search and genre, with totals', async () => {
    expect(names(await list({ type: 'movie', year: 2019 }))).toEqual(['Ad Astra (2019) 4K', 'Zeta (2019)']);
    expect(names(await list({ type: 'movie', quality: '4K' }))).toEqual(['Ad Astra (2019) 4K']);
    expect(names(await list({ type: 'live', quality: 'LQ' }))).toEqual(['AR | AMERICA TV *LQ']);
    const searched = await list({ type: 'movie', search: 'ASTRA' });
    expect(searched.total).toBe(1);
    expect(names(await list({ type: 'movie', genreId: 18 }))).toEqual(['Ad Astra (2019) 4K']);
    const genreAndYear = await list({ type: 'movie', genreId: 16, year: 2019 });
    expect(genreAndYear.total).toBe(0);
    const paged = await list({ type: 'movie', limit: 2, offset: 2 });
    expect(paged.total).toBe(5);
    expect(paged.items).toHaveLength(2);
  });

  it('rejects invalid filters', async () => {
    for (const bad of [{ type: 'movie', sort: 'rating' }, { type: 'movie', quality: '8K' }, { type: 'movie', year: 1800 }]) {
      expect(await handlers['catalog:list']?.({}, bad)).toEqual(
        expect.objectContaining({ error: expect.objectContaining({ code: 'INVALID_INPUT' }) }),
      );
    }
  });

  it('returns items with TMDB data merged; live is not_found', async () => {
    const items = (await list({ type: 'movie' })).items;
    const byName = new Map<string, EnrichedCatalogItem>(items.map((i) => [i.name, i]));
    expect(byName.get('Ad Astra (2019) 4K')).toMatchObject({
      enrichmentStatus: 'enriched',
      genres: ['Ciencia ficción', 'Drama'],
      posterUrl: 'https://image.tmdb.org/t/p/w342/p.jpg',
      providerAddedAt: 1733875200,
      titleYear: 2019,
      quality: '4K',
    });
    expect(byName.get('Matrix')?.enrichmentStatus).toBe('not_found');
    const live = (await list({ type: 'live' })).items;
    expect(live.every((i) => i.enrichmentStatus === 'not_found' && i.overview === null)).toBe(true);
  });

  it('grouped and getById also return enriched items', async () => {
    const grouped = (await handlers['catalog:grouped']?.({}, { type: 'movie' })) as {
      data: { groups: Array<{ items: EnrichedCatalogItem[] }> };
    };
    expect(grouped.data.groups[0]?.items.find((i) => i.name.startsWith('Ad Astra'))?.enrichmentStatus).toBe('enriched');
    const astraId = (await list({ type: 'movie', search: 'Astra' })).items[0]?.id;
    const byId = (await handlers['catalog:getById']?.({}, { type: 'movie', id: astraId })) as { data: EnrichedCatalogItem };
    expect(byId.data.overview).toBe('o');
  });

  it('search ignores accents and case', async () => {
    processM3UEntries(db, [entry('Pokémon: Detective Pikachu', 'http://p/movie/u/p/8.mkv')]);
    expect(names(await list({ type: 'movie', search: 'POKEMON' }))).toEqual(['Pokémon: Detective Pikachu']);
    expect(names(await list({ type: 'movie', search: 'pokémon' }))).toEqual(['Pokémon: Detective Pikachu']);
    expect((await list({ type: 'movie', search: '100%' })).total).toBe(0);
  });

  it('the no-category group: grouped title "" and catalog:list/facets with groupTitle ""', async () => {
    db.exec(`INSERT INTO vod_movies (name, url, group_title, title_year, added_at) VALUES ('Huérfana', 'o1', NULL, 2009, 1);
             INSERT INTO vod_movies (name, url, group_title, added_at) VALUES ('Vacía', 'o2', '', 1);`);
    const grouped = (await handlers['catalog:grouped']?.({}, { type: 'movie' })) as {
      data: { groups: Array<{ title: string; count: number }> };
    };
    expect(grouped.data.groups.find((g) => g.title === '')?.count).toBe(2);
    expect(names(await list({ type: 'movie', groupTitle: '' }))).toEqual(['Huérfana', 'Vacía']);
    expect((await list({ type: 'movie' })).total).toBe(7);
    const facets = ((await handlers['catalog:facets']?.({}, { type: 'movie', groupTitle: '' })) as {
      data: CatalogFacetsOutput;
    }).data;
    expect(facets.years).toEqual([2009]);
  });

  it('series are de-duplicated by show with stable totals and pages', async () => {
    db.exec(`
      INSERT INTO series (name, url, group_title, provider_added_at, added_at) VALUES
        ('Dark - S01E01 - Secretos', 's1', 'Series', 100, 1),
        ('Dark - S01E02 - Mentiras', 's2', 'Series', 300, 1),
        ('Lost', 's3', 'Series', 200, 1),
        ('Ozark', 's4', 'Series', NULL, 1);`);
    const all = await list({ type: 'series', sort: 'recent' });
    expect(all.total).toBe(3);
    expect(names(all)).toEqual(['Dark', 'Lost', 'Ozark']);
    // The newest row stands for the show.
    expect(all.items[0]?.providerAddedAt).toBe(300);
    const page2 = await list({ type: 'series', sort: 'name', limit: 2, offset: 2 });
    expect(page2.total).toBe(3);
    expect(names(page2)).toEqual(['Ozark']);
    expect(names(await list({ type: 'series', search: 'dark' }))).toEqual(['Dark']);
  });

  it('facets: years desc, qualities in order, Spanish genres and pending count', async () => {
    const facets = ((await handlers['catalog:facets']?.({}, { type: 'movie' })) as { data: CatalogFacetsOutput }).data;
    expect(facets.years).toEqual([2022, 2019, 2017]);
    expect(facets.qualities).toEqual(['4K', 'FHD']);
    expect(facets.genres.map((g) => g.name)).toEqual(['Animación', 'Ciencia ficción', 'Drama', 'Familia']);
    // "Sr." and "Zeta" have no cache row, but without a key nothing is on its way.
    expect(facets.pendingTmdb).toBe(0);
    const live = ((await handlers['catalog:facets']?.({}, { type: 'live', groupTitle: 'Canales' })) as {
      data: CatalogFacetsOutput;
    }).data;
    expect(live).toEqual({ years: [], qualities: ['FHD', 'LQ'], genres: [], pendingTmdb: 0 });
    expect(await handlers['catalog:facets']?.({}, { type: 'episode' })).toEqual(
      expect.objectContaining({ error: expect.objectContaining({ code: 'INVALID_INPUT' }) }),
    );
  });
});
