import type {
  CatalogEnrichmentStatus,
  TmdbCastMember,
  TmdbSeasonDetails,
  TmdbSeasonEpisode,
} from '../../../shared/types/ipc.js';
import type { LibraryDb } from '../../db/library.js';
import { TmdbAuthError, TmdbMissingError, TmdbRateLimitError } from './client.js';
import { yearOf } from './details-v2.js';
import { tmdbImageUrl } from './genres.js';
import type { PersonFetchRunner } from './person.js';

/** How long a season is served from library.db without asking TMDB. */
export const SEASON_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_SEASON_CAST = 20;

/** TMDB's placeholder names ("Episodio 3", "Episode 3", "Capítulo 3"): the provider title is better. */
const GENERIC_EPISODE_NAME = /^(episodio|episode|capítulo|cap\.?)\s*\d+$/i;

type TmdbPerson = { id?: number; name?: string; character?: string | null; profile_path?: string | null; order?: number };

export type TmdbSeasonResponse = {
  name?: string;
  overview?: string;
  poster_path?: string | null;
  air_date?: string | null;
  season_number?: number;
  episodes?: Array<{
    episode_number?: number;
    name?: string;
    overview?: string;
    still_path?: string | null;
    runtime?: number | null;
  }>;
  credits?: { cast?: TmdbPerson[] };
};

/** What library.db keeps of a season (the IPC payload without status). */
export type StoredSeason = Omit<TmdbSeasonDetails, 'status'>;

export type SeasonResult =
  | { ok: true; season: TmdbSeasonDetails }
  | { ok: false; reason: 'no_key' | 'key_rejected' };

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function positiveInt(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : null;
}

/** Episode name, or null when TMDB has none or only a generic one. */
export function episodeName(name: unknown): string | null {
  const trimmed = text(name);
  return trimmed && !GENERIC_EPISODE_NAME.test(trimmed) ? trimmed : null;
}

export function emptySeason(status: CatalogEnrichmentStatus, seasonNumber: number): TmdbSeasonDetails {
  return { status, seasonNumber, name: null, overview: null, posterUrl: null, airYear: null, cast: [], episodes: [] };
}

function seasonCast(list: readonly TmdbPerson[]): TmdbCastMember[] {
  return [...list]
    .filter((c) => text(c.name) !== null)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .slice(0, MAX_SEASON_CAST)
    .map((c) => ({
      id: positiveInt(c.id) ?? 0,
      name: text(c.name) ?? '',
      character: text(c.character),
      profileUrl: tmdbImageUrl(c.profile_path, 'w185'),
    }));
}

export function mapSeasonResponse(seasonNumber: number, res: TmdbSeasonResponse): StoredSeason {
  const episodes: TmdbSeasonEpisode[] = (res.episodes ?? [])
    .filter((e) => typeof e.episode_number === 'number' && Number.isInteger(e.episode_number))
    .map((e) => ({
      episodeNumber: e.episode_number ?? 0,
      name: episodeName(e.name),
      overview: text(e.overview),
      stillUrl: tmdbImageUrl(e.still_path, 'w300'),
      runtime: positiveInt(e.runtime),
    }))
    .sort((a, b) => a.episodeNumber - b.episodeNumber);
  return {
    seasonNumber,
    name: text(res.name),
    overview: text(res.overview),
    posterUrl: tmdbImageUrl(res.poster_path, 'w342'),
    airYear: yearOf(res.air_date),
    cast: seasonCast(res.credits?.cast ?? []),
    episodes,
  };
}

export function parseStoredSeason(json: unknown): StoredSeason | null {
  if (typeof json !== 'string') return null;
  try {
    const parsed = JSON.parse(json) as Partial<StoredSeason> | null;
    if (!parsed || typeof parsed.seasonNumber !== 'number' || !Array.isArray(parsed.episodes)) return null;
    return {
      seasonNumber: parsed.seasonNumber,
      name: typeof parsed.name === 'string' ? parsed.name : null,
      overview: typeof parsed.overview === 'string' ? parsed.overview : null,
      posterUrl: typeof parsed.posterUrl === 'string' ? parsed.posterUrl : null,
      airYear: typeof parsed.airYear === 'number' ? parsed.airYear : null,
      cast: Array.isArray(parsed.cast) ? parsed.cast : [],
      episodes: parsed.episodes,
    };
  } catch {
    return null;
  }
}

/** `tmdb_season_cache` in library.db, keyed by TMDB tv id and season number. */
export class TmdbSeasonCache {
  constructor(
    private readonly library: LibraryDb,
    private readonly now: () => number = Date.now,
  ) {}

  get(tmdbId: number, seasonNumber: number): { season: StoredSeason; fetchedAt: number } | null {
    const raw = this.library.db
      .prepare('SELECT payload, fetched_at FROM tmdb_season_cache WHERE tmdb_id = ? AND season_number = ?')
      .get(tmdbId, seasonNumber);
    const season = parseStoredSeason(raw?.payload);
    return season ? { season, fetchedAt: Number(raw?.fetched_at ?? 0) } : null;
  }

  isFresh(entry: { fetchedAt: number }): boolean {
    return this.now() - entry.fetchedAt < SEASON_TTL_MS;
  }

  put(tmdbId: number, season: StoredSeason): void {
    this.library.db
      .prepare(
        `INSERT INTO tmdb_season_cache (tmdb_id, season_number, payload, fetched_at) VALUES (?, ?, ?, ?)
         ON CONFLICT(tmdb_id, season_number) DO UPDATE SET payload = excluded.payload, fetched_at = excluded.fetched_at`,
      )
      .run(tmdbId, season.seasonNumber, JSON.stringify(season), this.now());
    this.library.markDirty();
  }
}

/** The slice of the TMDB service the season lookup needs. */
export type SeasonFetchRunner = PersonFetchRunner & {
  /** True while a job with this key is waiting or running in the queue. */
  hasJob(key: string): boolean;
};

/**
 * One season of a matched series: from library.db while fresh (7 days), else
 * from TMDB through the queue. Only a successful answer with an episode list
 * is stored; a network error, 5xx, exhausted 429 or malformed answer serves
 * the stored copy when there is one, else status "error" (404: "not_found").
 * Without a usable key (none, or rejected) a stored copy is still served,
 * fresh or stale; AUTH_FAILED only when nothing is stored. A fetch still in
 * the queue when the wait ends gives "pending", so the screen asks again.
 */
export async function seasonDetails(
  runner: SeasonFetchRunner,
  cache: TmdbSeasonCache,
  tmdbId: number,
  seasonNumber: number,
): Promise<SeasonResult> {
  const enriched = (season: StoredSeason): SeasonResult => ({ ok: true, season: { status: 'enriched', ...season } });
  const stored = cache.get(tmdbId, seasonNumber);
  const auth = runner.authState();
  if (stored && (cache.isFresh(stored) || auth !== 'ok')) return enriched(stored.season);
  if (auth === 'no_key') return { ok: false, reason: 'no_key' };
  if (auth === 'rejected') return { ok: false, reason: 'key_rejected' };

  const key = `season\0${tmdbId}\0${seasonNumber}`;
  const outcome = await runner.runVisible(key, async (client) => {
    try {
      const res = await client.season<TmdbSeasonResponse>(tmdbId, seasonNumber);
      if (!Array.isArray(res?.episodes)) return 'failed' as const;
      cache.put(tmdbId, mapSeasonResponse(seasonNumber, res));
      return 'stored' as const;
    } catch (err) {
      // The queue handles these (wait and retry, or stop on 401).
      if (err instanceof TmdbRateLimitError || err instanceof TmdbAuthError) throw err;
      return err instanceof TmdbMissingError ? ('missing' as const) : ('failed' as const);
    }
  });

  const latest = cache.get(tmdbId, seasonNumber);
  if (latest && cache.isFresh(latest)) return enriched(latest.season);
  if (stored) return enriched(stored.season);
  if (runner.authState() === 'rejected') return { ok: false, reason: 'key_rejected' };
  // Timed out (or joined another caller's job) while the fetch is still queued or running.
  if (outcome === null && runner.hasJob(key)) return { ok: true, season: emptySeason('pending', seasonNumber) };
  return { ok: true, season: emptySeason(outcome === 'missing' ? 'not_found' : 'error', seasonNumber) };
}
