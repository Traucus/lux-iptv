import type { LibraryDb } from '../../db/library.js';
import { TmdbAuthError, TmdbMissingError, TmdbRateLimitError, type TmdbClient } from './client.js';

/** How long a person's credits are served from library.db without asking TMDB. */
export const PERSON_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export type PersonCredit = { mediaType: 'movie' | 'tv'; id: number };

/** What library.db keeps of a person: only what the person screen needs. */
export type StoredPerson = { name: string | null; profilePath: string | null; credits: PersonCredit[] };

export type TmdbPersonResponse = {
  name?: string;
  profile_path?: string | null;
  combined_credits?: { cast?: Array<{ id?: number; media_type?: string }> };
};

export type PersonCreditsResult =
  | { ok: true; person: StoredPerson }
  | { ok: false; reason: 'no_key' | 'key_rejected' | 'not_found' | 'unavailable' };

export type TmdbAuthState = 'ok' | 'no_key' | 'rejected';

/** The slice of the TMDB service the person lookup needs. */
export type PersonFetchRunner = {
  authState(): TmdbAuthState;
  /** Runs one visible job through the shared queue; null when it did not run or did not finish in time. */
  runVisible<T>(key: string, job: (client: TmdbClient) => Promise<T>): Promise<T | null>;
};

function isCredit(value: PersonCredit | null): value is PersonCredit {
  return value !== null;
}

/** Acting credits only (`combined_credits.cast`; crew is ignored), movies and TV, without repeats. */
export function mapPersonResponse(res: TmdbPersonResponse): StoredPerson {
  const seen = new Set<string>();
  const credits = (res.combined_credits?.cast ?? [])
    .map((c): PersonCredit | null => {
      const mediaType = c.media_type === 'movie' || c.media_type === 'tv' ? c.media_type : null;
      if (!mediaType || typeof c.id !== 'number' || !Number.isInteger(c.id) || c.id <= 0) return null;
      const key = `${mediaType}:${c.id}`;
      if (seen.has(key)) return null;
      seen.add(key);
      return { mediaType, id: c.id };
    })
    .filter(isCredit);
  return {
    name: typeof res.name === 'string' && res.name.trim() ? res.name.trim() : null,
    profilePath: typeof res.profile_path === 'string' ? res.profile_path : null,
    credits,
  };
}

export function parseStoredPerson(json: unknown): StoredPerson | null {
  if (typeof json !== 'string') return null;
  try {
    const parsed = JSON.parse(json) as Partial<StoredPerson>;
    const credits = Array.isArray(parsed.credits)
      ? parsed.credits.filter(
          (c): c is PersonCredit =>
            (c?.mediaType === 'movie' || c?.mediaType === 'tv') && Number.isInteger(c.id),
        )
      : [];
    return {
      name: typeof parsed.name === 'string' ? parsed.name : null,
      profilePath: typeof parsed.profilePath === 'string' ? parsed.profilePath : null,
      credits,
    };
  } catch {
    return null;
  }
}

/** `tmdb_person_cache` in library.db. */
export class TmdbPersonCache {
  constructor(
    private readonly library: LibraryDb,
    private readonly now: () => number = Date.now,
  ) {}

  get(personId: number): { person: StoredPerson; fetchedAt: number } | null {
    const raw = this.library.db
      .prepare('SELECT payload, fetched_at FROM tmdb_person_cache WHERE person_id = ?')
      .get(personId);
    const person = parseStoredPerson(raw?.payload);
    return person ? { person, fetchedAt: Number(raw?.fetched_at ?? 0) } : null;
  }

  isFresh(entry: { fetchedAt: number }): boolean {
    return this.now() - entry.fetchedAt < PERSON_TTL_MS;
  }

  put(personId: number, person: StoredPerson): void {
    this.library.db
      .prepare(
        `INSERT INTO tmdb_person_cache (person_id, payload, fetched_at) VALUES (?, ?, ?)
         ON CONFLICT(person_id) DO UPDATE SET payload = excluded.payload, fetched_at = excluded.fetched_at`,
      )
      .run(personId, JSON.stringify(person), this.now());
    this.library.markDirty();
  }
}

/**
 * A person's acting credits: from library.db while fresh (7 days), else from
 * TMDB through the queue. Only a successful answer that carries
 * `combined_credits` is stored; a network error, 5xx, exhausted 429 or an
 * answer without credits serves the stored copy when there is one.
 */
export async function personCredits(
  runner: PersonFetchRunner,
  cache: TmdbPersonCache,
  personId: number,
): Promise<PersonCreditsResult> {
  const auth = runner.authState();
  if (auth === 'no_key') return { ok: false, reason: 'no_key' };
  if (auth === 'rejected') return { ok: false, reason: 'key_rejected' };
  const stored = cache.get(personId);
  if (stored && cache.isFresh(stored)) return { ok: true, person: stored.person };

  const outcome = await runner.runVisible(`person\0${personId}`, async (client) => {
    try {
      const res = await client.person<TmdbPersonResponse>(personId);
      // Without the appended credits block the answer is malformed: an empty
      // list must not be stored for 7 days over a good one.
      if (!Array.isArray(res?.combined_credits?.cast)) return 'failed' as const;
      cache.put(personId, mapPersonResponse(res));
      return 'stored' as const;
    } catch (err) {
      // The queue handles these (wait and retry, or stop on 401).
      if (err instanceof TmdbRateLimitError || err instanceof TmdbAuthError) throw err;
      return err instanceof TmdbMissingError ? ('missing' as const) : ('failed' as const);
    }
  });

  const latest = cache.get(personId);
  if (latest && cache.isFresh(latest)) return { ok: true, person: latest.person };
  if (runner.authState() === 'rejected') return { ok: false, reason: 'key_rejected' };
  if (stored) return { ok: true, person: stored.person };
  return { ok: false, reason: outcome === 'missing' ? 'not_found' : 'unavailable' };
}
