import type { TmdbKind } from './genres.js';

export const TMDB_API_BASE_URL = 'https://api.themoviedb.org/3';
const REQUEST_TIMEOUT_MS = 10_000;
/** Wait used when a 429 comes without a usable Retry-After header. */
const DEFAULT_RETRY_AFTER_S = 2;

export type FetchLike = (url: string, init?: { signal?: AbortSignal; headers?: Record<string, string> }) => Promise<{
  ok: boolean;
  status: number;
  headers: { get(name: string): string | null };
  json(): Promise<unknown>;
}>;

/** 401: the key is wrong or revoked. Stops the queue until the key changes. */
export class TmdbAuthError extends Error {
  constructor() {
    super('TMDB rejected the API key (401)');
    this.name = 'TmdbAuthError';
  }
}

/** 429: wait `retryAfterSeconds` before the next request. */
export class TmdbRateLimitError extends Error {
  constructor(readonly retryAfterSeconds: number) {
    super(`TMDB rate limit (429), retry after ${retryAfterSeconds}s`);
    this.name = 'TmdbRateLimitError';
  }
}

/** Network failure, timeout, 5xx or any other unexpected answer: retry later. */
export class TmdbTransientError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TmdbTransientError';
  }
}

/** 404 on a details endpoint. */
export class TmdbMissingError extends Error {
  constructor() {
    super('TMDB resource not found (404)');
    this.name = 'TmdbMissingError';
  }
}

export type TmdbSearchResult = {
  id: number;
  title?: string;
  name?: string;
  original_title?: string;
  original_name?: string;
  overview?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  vote_average?: number;
  vote_count?: number;
  release_date?: string;
  first_air_date?: string;
  genre_ids?: number[];
};

export function parseRetryAfter(value: string | null): number {
  if (!value) return DEFAULT_RETRY_AFTER_S;
  const seconds = Number(value.trim());
  if (Number.isFinite(seconds) && seconds >= 0) return Math.ceil(seconds);
  const date = Date.parse(value);
  if (Number.isFinite(date)) return Math.max(0, Math.ceil((date - Date.now()) / 1000));
  return DEFAULT_RETRY_AFTER_S;
}

export class TmdbClient {
  constructor(
    private readonly apiKey: string,
    private readonly fetchImpl: FetchLike = globalThis.fetch as unknown as FetchLike,
    private readonly timeoutMs = REQUEST_TIMEOUT_MS,
  ) {}

  async get<T>(path: string, params: Record<string, string | number | undefined>): Promise<T> {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined) query.set(key, String(value));
    }
    query.set('api_key', this.apiKey);
    let response: Awaited<ReturnType<FetchLike>>;
    try {
      response = await this.fetchImpl(`${TMDB_API_BASE_URL}${path}?${query.toString()}`, {
        signal: AbortSignal.timeout(this.timeoutMs),
        headers: { Accept: 'application/json' },
      });
    } catch (err) {
      throw new TmdbTransientError(`TMDB network error: ${err instanceof Error ? err.name : 'unknown'}`);
    }
    if (response.status === 401) throw new TmdbAuthError();
    if (response.status === 429) {
      throw new TmdbRateLimitError(parseRetryAfter(response.headers.get('retry-after')));
    }
    if (response.status === 404) throw new TmdbMissingError();
    if (!response.ok) throw new TmdbTransientError(`TMDB HTTP ${response.status}`);
    try {
      return (await response.json()) as T;
    } catch {
      throw new TmdbTransientError('TMDB answered with invalid JSON');
    }
  }

  /** Top 5 search results in es-MX. */
  async search(kind: TmdbKind, query: string, year: number | null): Promise<TmdbSearchResult[]> {
    const yearParam = kind === 'movie' ? 'year' : 'first_air_date_year';
    const data = await this.get<{ results?: TmdbSearchResult[] }>(`/search/${kind}`, {
      query,
      language: 'es-MX',
      include_adult: 'false',
      [yearParam]: year ?? undefined,
    });
    return Array.isArray(data.results) ? data.results.slice(0, 5) : [];
  }

  /** Overview of one item in another language ("" when TMDB has none). */
  async overview(kind: TmdbKind, id: number, language: string): Promise<string> {
    const data = await this.get<{ overview?: string }>(`/${kind}/${id}`, { language });
    return typeof data.overview === 'string' ? data.overview.trim() : '';
  }

  /**
   * Full record for the detail page: credits, videos and the age ratings
   * (`release_dates` for movies, `content_ratings` for TV) in one request.
   */
  details<T>(kind: TmdbKind, id: number): Promise<T> {
    return this.get<T>(`/${kind}/${id}`, {
      language: 'es-MX',
      append_to_response: kind === 'movie' ? 'credits,videos,release_dates' : 'credits,videos,content_ratings',
      include_video_language: 'es,en,null',
    });
  }

  /** One season of a TV show with its cast, for the season page. */
  season<T>(tvId: number, seasonNumber: number): Promise<T> {
    return this.get<T>(`/tv/${tvId}/season/${seasonNumber}`, { language: 'es-MX', append_to_response: 'credits' });
  }

  /** A person with their movie and TV credits (`combined_credits`), for the person screen. */
  person<T>(id: number): Promise<T> {
    return this.get<T>(`/person/${id}`, { language: 'es-MX', append_to_response: 'combined_credits' });
  }
}
