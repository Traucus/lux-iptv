import type { TmdbClient, TmdbSearchResult } from './client.js';
import { kindForType, type TmdbContentType, type TmdbKind } from './genres.js';
import { preprocessTitle } from './preprocess.js';
import { isSimilarTitle } from './similarity.js';

export type TmdbSummary = {
  tmdbId: number;
  title: string;
  overview: string | null;
  posterPath: string | null;
  backdropPath: string | null;
  voteAverage: number | null;
  releaseYear: number | null;
  genreIds: number[];
};

function resultYear(result: TmdbSearchResult): number | null {
  const date = result.release_date ?? result.first_air_date ?? '';
  const year = Number(date.slice(0, 4));
  return Number.isInteger(year) && year > 1800 ? year : null;
}

function resultTitles(result: TmdbSearchResult): string[] {
  return [result.title, result.name, result.original_title, result.original_name].filter(
    (t): t is string => typeof t === 'string' && t.trim().length > 0,
  );
}

/**
 * First result whose title or original title is highly similar to `title`
 * and whose year differs by at most 1 when both are known. The rating is
 * never looked at.
 */
export function pickMatch(
  results: readonly TmdbSearchResult[],
  title: string,
  year: number | null,
  strictNumbers = false,
): TmdbSearchResult | null {
  for (const result of results.slice(0, 5)) {
    if (!resultTitles(result).some((candidate) => isSimilarTitle(title, candidate, strictNumbers))) continue;
    const candidateYear = resultYear(result);
    if (year !== null && candidateYear !== null && Math.abs(year - candidateYear) > 1) continue;
    return result;
  }
  return null;
}

function toSummary(result: TmdbSearchResult, overview: string | null): TmdbSummary {
  return {
    tmdbId: result.id,
    title: result.title ?? result.name ?? '',
    overview,
    posterPath: result.poster_path ?? null,
    backdropPath: result.backdrop_path ?? null,
    voteAverage: typeof result.vote_average === 'number' ? result.vote_average : null,
    releaseYear: resultYear(result),
    genreIds: Array.isArray(result.genre_ids) ? result.genre_ids.filter((id) => Number.isInteger(id)) : [],
  };
}

/** es-MX overview from the search result; else es-ES, then en-US, for this item only. */
async function resolveOverview(client: TmdbClient, kind: TmdbKind, result: TmdbSearchResult): Promise<string | null> {
  const local = result.overview?.trim() ?? '';
  if (local) return local;
  for (const language of ['es-ES', 'en-US']) {
    const text = await client.overview(kind, result.id, language);
    if (text) return text;
  }
  return null;
}

/**
 * Searches TMDB for a catalog name. Returns null when nothing matches after
 * one retry without the year. Throws the client errors (auth, rate limit,
 * network) so the caller can keep what it already has.
 */
export async function findMatch(
  client: TmdbClient,
  type: TmdbContentType,
  name: string,
  providerYear: number | null = null,
): Promise<TmdbSummary | null> {
  const kind = kindForType(type);
  const { title, year: nameYear, titleWithYear } = preprocessTitle(name);
  const year = nameYear ?? providerYear;
  let match = pickMatch(await client.search(kind, title, year), title, year);
  if (!match && year !== null) {
    // Retry once without the year: no year filter and no year check. A
    // trailing number may be part of the title ("Wonder Woman 1984"), so the
    // retry searches with it, prefers a result carrying that same number,
    // and only then accepts the title without it.
    const query = titleWithYear ?? title;
    const results = await client.search(kind, query, null);
    match = titleWithYear
      ? (pickMatch(results, titleWithYear, null, true) ?? pickMatch(results, title, null))
      : pickMatch(results, title, null);
  }
  if (!match) return null;
  return toSummary(match, await resolveOverview(client, kind, match));
}
