import type {
  CatalogEnrichmentStatus,
  CatalogItem,
  CatalogType,
  EnrichedCatalogItem,
  EnrichmentStatus,
  TmdbDetails,
} from '../../../shared/types/ipc.js';
import { LIBRARY_BULK_FLUSH_DELAY_MS, LIBRARY_FLUSH_DELAY_MS, type LibraryDb } from '../../db/library.js';
import type { SqlJsCompatDb } from '../../db/sqljs-adapter.js';
import { seriesShowTitle } from '../classifier.js';
import { MATCH_TTL_MS, TmdbCache, type TmdbCacheRow } from './cache.js';
import { TmdbAuthError, TmdbClient, TmdbRateLimitError, type FetchLike } from './client.js';
import { buildTmdbDetails, emptyDetails, parseStoredDetails } from './details.js';
import { fetchStoredDetails } from './details-fetch.js';
import { genreName, type TmdbContentType } from './genres.js';
import { findMatch, type TmdbSummary } from './matcher.js';
import { withEnrichment, withoutEnrichment } from './merge.js';
import { personCredits, TmdbPersonCache, type PersonCreditsResult, type TmdbAuthState } from './person.js';
import { realClock, TmdbQueue, type QueueClock, type QueuePriority } from './queue.js';
import { emptySeason, seasonDetails, TmdbSeasonCache, type SeasonResult } from './season.js';

export type TmdbKeySource = {
  hasTmdbKey(): boolean;
  getTmdbKeyPlain(): Promise<string | null>;
};

export type TmdbServiceOptions = {
  library: LibraryDb;
  catalogDb: SqlJsCompatDb;
  keySource: TmdbKeySource;
  fetchImpl?: FetchLike;
  clock?: QueueClock;
  concurrency?: number;
  backgroundDelayMs?: number;
  /** How long tmdb:details waits for its summary. */
  ensureTimeoutMs?: number;
};

/** After a failed attempt the item is not retried (and reads say "error") for this long. */
export const FAILURE_COOLDOWN_MS = 60_000;

const CATALOG_TABLES: Record<TmdbContentType, string> = { movie: 'vod_movies', series: 'series' };

/**
 * TMDB enrichment in main: matching, cache in library.db and a queue that
 * serves visible items before the slow background pass over the catalog.
 */
export class TmdbService {
  readonly cache: TmdbCache;
  readonly personCache: TmdbPersonCache;
  readonly seasonCache: TmdbSeasonCache;
  private readonly queue: TmdbQueue;
  private readonly clock: QueueClock;
  private client: TmdbClient | null = null;
  /** TMDB answered 401, or the stored key cannot be read: stop until the key changes. */
  private keyRejected = false;
  private readonly failures = new Map<string, number>();
  private lastEnrichedAt: number | null = null;
  private ingestRunning = false;
  private backgroundActive = false;

  constructor(private readonly options: TmdbServiceOptions) {
    this.clock = options.clock ?? realClock;
    this.cache = new TmdbCache(options.library, this.clock.now);
    this.personCache = new TmdbPersonCache(options.library, this.clock.now);
    this.seasonCache = new TmdbSeasonCache(options.library, this.clock.now);
    this.queue = new TmdbQueue({
      concurrency: options.concurrency ?? 4,
      clock: this.clock,
      backgroundDelayMs: options.backgroundDelayMs ?? 150,
      onAuthError: () => {
        this.keyRejected = true;
      },
      onIdle: () => this.setBackgroundActive(false),
    });
  }

  /** Cache key for a catalog name: series use the show title without episode tails. */
  cacheName(type: TmdbContentType, name: string): string {
    return type === 'series' ? seriesShowTitle(name) : name.trim();
  }

  /** True when a key exists and it was neither rejected by TMDB nor unreadable. */
  isActive(): boolean {
    return !this.keyRejected && this.options.keySource.hasTmdbKey();
  }

  status(): EnrichmentStatus {
    return {
      queueLength: this.queue.pending,
      isRunning: this.queue.running > 0,
      lastEnrichedAt: this.lastEnrichedAt,
    };
  }

  /**
   * Merges cached TMDB data into catalog items and queues, with visible
   * priority, every movie or series that has no fresh cache row.
   */
  enrich(type: CatalogType, items: readonly CatalogItem[]): EnrichedCatalogItem[] {
    if (type !== 'movie' && type !== 'series') return items.map((i) => withoutEnrichment(i, 'not_found'));
    const rows = this.cache.getMany(type, items.map((i) => this.cacheName(type, i.name)));
    const active = this.isActive();
    return items.map((item) => {
      const key = this.cacheName(type, item.name);
      const row = rows.get(key);
      const expired = row ? this.cache.isExpired(row) : true;
      if (active && expired) void this.request(type, key, row ? 'background' : 'visible', item.year);
      if (row?.status === 'matched') return withEnrichment(item, type, row);
      if (row && !expired) return withoutEnrichment(item, 'not_found');
      return withoutEnrichment(item, this.missingStatus(type, key, row !== undefined));
    });
  }

  private missingStatus(type: TmdbContentType, key: string, hadRow: boolean): CatalogEnrichmentStatus {
    if (this.keyRejected) return 'error';
    if (!this.options.keySource.hasTmdbKey()) return 'not_found';
    if (this.recentlyFailed(type, key)) return 'error';
    return hadRow ? 'not_found' : 'pending';
  }

  private failureKey(type: TmdbContentType, name: string): string {
    return `${type}\0${name}`;
  }

  private recentlyFailed(type: TmdbContentType, name: string): boolean {
    const at = this.failures.get(this.failureKey(type, name));
    return at !== undefined && this.clock.now() - at < FAILURE_COOLDOWN_MS;
  }

  /** Queues one cache name. Resolves when its job ends (or immediately if skipped). */
  request(
    type: TmdbContentType,
    name: string,
    priority: QueuePriority,
    providerYear: number | null = null,
  ): Promise<void> {
    if (!this.isActive() || this.recentlyFailed(type, name)) return Promise.resolve();
    const key = this.failureKey(type, name);
    return this.queue.enqueue(key, priority, () => this.process(type, name, providerYear));
  }

  /** Client for the stored key. An unreadable key stops everything like a 401. */
  private async getClient(): Promise<TmdbClient | null> {
    if (this.client) return this.client;
    let key: string | null = null;
    try {
      key = await this.options.keySource.getTmdbKeyPlain();
    } catch {
      key = null;
    }
    if (!key) {
      this.keyRejected = true;
      this.queue.clear();
      return null;
    }
    this.client = new TmdbClient(key, this.options.fetchImpl);
    return this.client;
  }

  private async process(type: TmdbContentType, name: string, providerYear: number | null): Promise<void> {
    const client = await this.getClient();
    if (!client) return;
    try {
      const summary = await findMatch(client, type, name, providerYear);
      const previous = this.cache.get(type, name);
      if (summary) this.cache.putMatch(type, name, summary);
      // A refresh that finds nothing keeps an earlier match instead of erasing it.
      else if (previous?.status === 'matched') this.cache.putMatch(type, name, previousSummary(previous));
      else this.cache.putNotFound(type, name);
      this.failures.delete(this.failureKey(type, name));
      this.lastEnrichedAt = this.clock.now();
    } catch (err) {
      // The queue handles these (wait and retry, or stop).
      if (err instanceof TmdbRateLimitError || err instanceof TmdbAuthError) throw err;
      // Network, 5xx, bad JSON or anything unexpected: "error" for the cooldown, then retried.
      this.failures.set(this.failureKey(type, name), this.clock.now());
    }
  }

  /** Detail metadata for the detail page; waits (bounded) for the summary first. */
  async details(type: TmdbContentType, catalogName: string, providerYear: number | null): Promise<TmdbDetails> {
    const name = this.cacheName(type, catalogName);
    let row = this.cache.get(type, name);
    if ((!row || this.cache.isExpired(row)) && this.isActive()) {
      await this.withTimeout(this.request(type, name, 'visible', providerYear));
      row = this.cache.get(type, name);
    }
    if (!row) return emptyDetails(this.missingStatus(type, name, false));
    if (row.status !== 'matched' || row.tmdbId === null) return emptyDetails('not_found');
    const fresh = row.detailsAt !== null && this.clock.now() - row.detailsAt < MATCH_TTL_MS;
    const stored = parseStoredDetails(row.detailsJson);
    // Cast saved before person ids were kept, and details saved before
    // fichas v2, are stale too; if the refetch fails, the stored details are
    // still served (cast id 0, v2 fields null / []).
    const outdated = stored !== null && (stored.castWithoutIds || stored.beforeV2);
    if ((!fresh || !stored || outdated) && this.isActive()) {
      return buildTmdbDetails(type, row, (await this.queueDetails(type, name, row.tmdbId)) ?? stored);
    }
    return buildTmdbDetails(type, row, stored);
  }

  /** Details request through the queue (visible), so 429 and 401 are handled like searches. */
  private queueDetails(type: TmdbContentType, name: string, tmdbId: number) {
    return this.runVisible(`${this.failureKey(type, name)}\0details`, (client) =>
      fetchStoredDetails(client, this.cache, type, name, tmdbId),
    );
  }

  /**
   * Runs one visible job with the current client through the queue (same
   * concurrency, Retry-After and 401 stop as searches). Null when it did not
   * run (no key, deduplicated, stopped) or did not finish within the bound.
   */
  async runVisible<T>(key: string, job: (client: TmdbClient) => Promise<T>): Promise<T | null> {
    const box: { value: T | null } = { value: null };
    const pending = this.queue.enqueue(key, 'visible', async () => {
      const client = await this.getClient();
      if (client) box.value = await job(client);
    });
    await this.withTimeout(pending);
    return box.value;
  }

  authState(): TmdbAuthState {
    if (!this.options.keySource.hasTmdbKey()) return 'no_key';
    return this.keyRejected ? 'rejected' : 'ok';
  }

  /** Acting credits of a TMDB person (7-day cache in library.db). */
  personCredits(personId: number): Promise<PersonCreditsResult> {
    return personCredits(this, this.personCache, personId);
  }

  /** True while a job with this key is waiting or running in the queue. */
  hasJob(key: string): boolean {
    return this.queue.has(key);
  }

  /**
   * One season of a catalog series (by its name and provider year, matched
   * like the catalog and tmdb:details). A series not matched yet gives empty
   * data with its enrichment status (a missing row is queued).
   */
  async season(catalogName: string, seasonNumber: number, providerYear: number | null = null): Promise<SeasonResult> {
    const name = this.cacheName('series', catalogName);
    const row = this.cache.get('series', name);
    if (!row || this.cache.isExpired(row)) {
      void this.request('series', name, row ? 'background' : 'visible', providerYear);
    }
    if (row?.status !== 'matched' || row.tmdbId === null) {
      const status = row ? 'not_found' : this.missingStatus('series', name, false);
      return { ok: true, season: emptySeason(status, seasonNumber) };
    }
    return seasonDetails(this, this.seasonCache, row.tmdbId, seasonNumber);
  }

  /** Cache names of matched items with these TMDB ids. */
  namesForTmdbIds(type: TmdbContentType, tmdbIds: readonly number[]): Set<string> {
    return this.cache.namesForTmdbIds(type, tmdbIds);
  }

  /**
   * Cache names sharing TMDB genres with a catalog title, and how many they
   * share; the title itself (same name or TMDB id) is left out. Null when the
   * title has no TMDB genres.
   */
  genreOverlap(type: TmdbContentType, catalogName: string): Map<string, number> | null {
    const name = this.cacheName(type, catalogName);
    const row = this.cache.get(type, name);
    if (row?.status !== 'matched' || row.genreIds.length === 0) return null;
    const shared = this.cache.sharedGenreCounts(type, row.genreIds, row.tmdbId);
    shared.delete(name);
    return shared;
  }

  private withTimeout(pending: Promise<void>): Promise<void> {
    // Wall-clock bound, independent of the queue clock (which tests fake).
    const ms = this.options.ensureTimeoutMs ?? 15_000;
    return Promise.race([pending, realClock.sleep(ms)]);
  }

  /**
   * Spanish genres present among matched items with these catalog names, and
   * how many are still on their way: queued or running, or not attempted yet
   * while the background pass runs. 0 when TMDB is not active.
   */
  genreFacets(type: TmdbContentType, catalogNames: readonly string[]) {
    const keys = [...new Set(catalogNames.map((n) => this.cacheName(type, n)))];
    const rows = this.cache.getMany(type, keys);
    const ids = new Set<number>();
    for (const row of rows.values()) {
      if (row.status === 'matched') for (const id of row.genreIds) ids.add(id);
    }
    const genres = [...ids]
      .map((id) => ({ id, name: genreName(type, id) }))
      .filter((g): g is { id: number; name: string } => g.name !== null)
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
    if (!this.isActive()) return { genres, pending: 0 };
    const pending = keys.filter((k) => {
      if (rows.has(k)) return false;
      const key = this.failureKey(type, k);
      return this.queue.has(key) || (this.backgroundActive && !this.failures.has(key));
    }).length;
    return { genres, pending };
  }

  namesWithGenre(type: TmdbContentType, genreId: number): Set<string> {
    return new Set(this.cache.namesWithGenre(type, genreId));
  }

  private setBackgroundActive(active: boolean): void {
    this.backgroundActive = active;
    this.options.library.setFlushDelay(active ? LIBRARY_BULK_FLUSH_DELAY_MS : LIBRARY_FLUSH_DELAY_MS);
  }

  /** Queues, with background priority, every movie and series with no cache row. */
  startBackgroundPass(): number {
    if (!this.isActive() || this.ingestRunning) return 0;
    let queued = 0;
    for (const type of ['movie', 'series'] as const) {
      const cached = this.cache.names(type);
      const rows = this.options.catalogDb.prepare(`SELECT name, year FROM ${CATALOG_TABLES[type]}`).all();
      for (const row of rows) {
        const name = this.cacheName(type, String(row.name ?? ''));
        if (!name || cached.has(name) || this.queue.has(this.failureKey(type, name))) continue;
        cached.add(name);
        if (queued === 0) this.setBackgroundActive(true);
        void this.request(type, name, 'background', typeof row.year === 'number' ? row.year : null);
        queued++;
      }
    }
    return queued;
  }

  onIngestStarted(): void {
    this.ingestRunning = true;
    this.queue.pause();
  }

  onIngestFinished(): void {
    this.ingestRunning = false;
    this.queue.resume();
    this.startBackgroundPass();
  }

  /** tmdb:setKey / tmdb:clearKey: forget the client, clear the 401 stop and start again. */
  onKeyChanged(): void {
    this.client = null;
    this.keyRejected = false;
    this.failures.clear();
    if (!this.options.keySource.hasTmdbKey()) {
      this.queue.clear();
      return;
    }
    this.queue.restart();
    this.startBackgroundPass();
  }

  dispose(): void {
    this.queue.pause();
    this.queue.clear();
  }
}

function previousSummary(row: TmdbCacheRow): TmdbSummary {
  return {
    tmdbId: row.tmdbId ?? 0,
    title: row.title ?? '',
    overview: row.overview,
    posterPath: row.posterPath,
    backdropPath: row.backdropPath,
    voteAverage: row.voteAverage,
    releaseYear: row.releaseYear,
    genreIds: row.genreIds,
  };
}
