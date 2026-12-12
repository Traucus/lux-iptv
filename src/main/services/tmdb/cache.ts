import type { LibraryDb } from '../../db/library.js';
import type { TmdbContentType } from './genres.js';
import type { TmdbSummary } from './matcher.js';

const DAY_MS = 24 * 60 * 60 * 1000;
export const MATCH_TTL_MS = 30 * DAY_MS;
export const NOT_FOUND_TTL_MS = 7 * DAY_MS;

export type TmdbCacheRow = {
  contentType: TmdbContentType;
  name: string;
  status: 'matched' | 'not_found';
  tmdbId: number | null;
  title: string | null;
  overview: string | null;
  posterPath: string | null;
  backdropPath: string | null;
  voteAverage: number | null;
  releaseYear: number | null;
  genreIds: number[];
  detailsJson: string | null;
  detailsAt: number | null;
  fetchedAt: number;
  expiresAt: number;
};

function str(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function num(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function parseIds(value: unknown): number[] {
  if (typeof value !== 'string') return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((id): id is number => Number.isInteger(id)) : [];
  } catch {
    return [];
  }
}

function toRow(raw: Record<string, unknown>): TmdbCacheRow {
  return {
    contentType: raw.content_type === 'series' ? 'series' : 'movie',
    name: String(raw.name ?? ''),
    status: raw.status === 'matched' ? 'matched' : 'not_found',
    tmdbId: num(raw.tmdb_id),
    title: str(raw.title),
    overview: str(raw.overview),
    posterPath: str(raw.poster_path),
    backdropPath: str(raw.backdrop_path),
    voteAverage: num(raw.vote_average),
    releaseYear: num(raw.release_year),
    genreIds: parseIds(raw.genre_ids),
    detailsJson: str(raw.details_json),
    detailsAt: num(raw.details_at),
    fetchedAt: num(raw.fetched_at) ?? 0,
    expiresAt: num(raw.expires_at) ?? 0,
  };
}

/** TMDB results cached in library.db, keyed by content type and catalog name. */
export class TmdbCache {
  constructor(
    private readonly library: LibraryDb,
    private readonly now: () => number = Date.now,
  ) {}

  get(type: TmdbContentType, name: string): TmdbCacheRow | null {
    const raw = this.library.db
      .prepare('SELECT * FROM tmdb_cache WHERE content_type = ? AND name = ?')
      .get(type, name);
    return raw ? toRow(raw) : null;
  }

  getMany(type: TmdbContentType, names: readonly string[]): Map<string, TmdbCacheRow> {
    const out = new Map<string, TmdbCacheRow>();
    if (names.length === 0) return out;
    const rows = this.library.db
      .prepare(
        'SELECT * FROM tmdb_cache WHERE content_type = ? AND name IN (SELECT value FROM json_each(?))',
      )
      .all(type, JSON.stringify([...new Set(names)]));
    for (const raw of rows) {
      const row = toRow(raw);
      out.set(row.name, row);
    }
    return out;
  }

  /** Every cached name of a type (fresh or not). */
  names(type: TmdbContentType): Set<string> {
    const rows = this.library.db.prepare('SELECT name FROM tmdb_cache WHERE content_type = ?').all(type);
    return new Set(rows.map((r) => String(r.name)));
  }

  /** Names of matched items that have the given TMDB genre. */
  namesWithGenre(type: TmdbContentType, genreId: number): string[] {
    const rows = this.library.db
      .prepare(
        `SELECT name FROM tmdb_cache
         WHERE content_type = ? AND status = 'matched'
           AND EXISTS (SELECT 1 FROM json_each(tmdb_cache.genre_ids) WHERE value = ?)`,
      )
      .all(type, genreId);
    return rows.map((r) => String(r.name));
  }

  /**
   * Matched names that share at least one of `genreIds`, with how many they
   * share. Rows with `excludeTmdbId` (the title itself) are left out.
   */
  sharedGenreCounts(type: TmdbContentType, genreIds: readonly number[], excludeTmdbId: number | null): Map<string, number> {
    const rows = this.library.db
      .prepare(
        `SELECT name, shared FROM (
           SELECT name, tmdb_id,
             (SELECT COUNT(DISTINCT value) FROM json_each(tmdb_cache.genre_ids)
              WHERE value IN (SELECT value FROM json_each(?))) AS shared
           FROM tmdb_cache WHERE content_type = ? AND status = 'matched'
         ) WHERE shared > 0 AND (? IS NULL OR tmdb_id IS NOT ?)`,
      )
      .all(JSON.stringify(genreIds), type, excludeTmdbId, excludeTmdbId);
    return new Map(rows.map((r) => [String(r.name), Number(r.shared)] as const));
  }

  /** Matched names whose TMDB id is in `tmdbIds`. */
  namesForTmdbIds(type: TmdbContentType, tmdbIds: readonly number[]): Set<string> {
    if (tmdbIds.length === 0) return new Set();
    const rows = this.library.db
      .prepare(
        `SELECT name FROM tmdb_cache WHERE content_type = ? AND status = 'matched'
           AND tmdb_id IN (SELECT value FROM json_each(?))`,
      )
      .all(type, JSON.stringify(tmdbIds));
    return new Set(rows.map((r) => String(r.name)));
  }

  isExpired(row: TmdbCacheRow): boolean {
    return row.expiresAt <= this.now();
  }

  putMatch(type: TmdbContentType, name: string, summary: TmdbSummary): void {
    const now = this.now();
    this.library.db
      .prepare(
        `INSERT INTO tmdb_cache (content_type, name, status, tmdb_id, title, overview, poster_path, backdrop_path,
           vote_average, release_year, genre_ids, details_json, details_at, fetched_at, expires_at)
         VALUES (?, ?, 'matched', ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?)
         ON CONFLICT(content_type, name) DO UPDATE SET
           status = 'matched', tmdb_id = excluded.tmdb_id, title = excluded.title, overview = excluded.overview,
           poster_path = excluded.poster_path, backdrop_path = excluded.backdrop_path,
           vote_average = excluded.vote_average, release_year = excluded.release_year,
           genre_ids = excluded.genre_ids,
           details_json = CASE WHEN tmdb_cache.tmdb_id = excluded.tmdb_id THEN tmdb_cache.details_json END,
           details_at = CASE WHEN tmdb_cache.tmdb_id = excluded.tmdb_id THEN tmdb_cache.details_at END,
           fetched_at = excluded.fetched_at, expires_at = excluded.expires_at`,
      )
      .run(
        type,
        name,
        summary.tmdbId,
        summary.title,
        summary.overview,
        summary.posterPath,
        summary.backdropPath,
        summary.voteAverage,
        summary.releaseYear,
        JSON.stringify(summary.genreIds),
        now,
        now + MATCH_TTL_MS,
      );
    this.library.markDirty();
  }

  putNotFound(type: TmdbContentType, name: string): void {
    const now = this.now();
    this.library.db
      .prepare(
        `INSERT INTO tmdb_cache (content_type, name, status, genre_ids, fetched_at, expires_at)
         VALUES (?, ?, 'not_found', '[]', ?, ?)
         ON CONFLICT(content_type, name) DO UPDATE SET
           status = 'not_found', tmdb_id = NULL, title = NULL, overview = NULL, poster_path = NULL,
           backdrop_path = NULL, vote_average = NULL, release_year = NULL, genre_ids = '[]',
           details_json = NULL, details_at = NULL,
           fetched_at = excluded.fetched_at, expires_at = excluded.expires_at`,
      )
      .run(type, name, now, now + NOT_FOUND_TTL_MS);
    this.library.markDirty();
  }

  putDetails(type: TmdbContentType, name: string, detailsJson: string): void {
    this.library.db
      .prepare('UPDATE tmdb_cache SET details_json = ?, details_at = ? WHERE content_type = ? AND name = ?')
      .run(detailsJson, this.now(), type, name);
    this.library.markDirty();
  }
}
