import type { TmdbCache } from './cache.js';
import { TmdbAuthError, TmdbRateLimitError, type TmdbClient } from './client.js';
import { mapDetailsResponse, type StoredDetails, type TmdbDetailsResponse } from './details.js';
import { kindForType, type TmdbContentType } from './genres.js';

/**
 * Fetches `/movie|tv/{id}` with credits and videos and stores the mapped
 * result. 429 and 401 are thrown for the queue; any other failure gives null
 * and keeps whatever was stored.
 */
export async function fetchStoredDetails(
  client: TmdbClient,
  cache: TmdbCache,
  type: TmdbContentType,
  name: string,
  tmdbId: number,
): Promise<StoredDetails | null> {
  try {
    const res = await client.details<TmdbDetailsResponse>(kindForType(type), tmdbId);
    const stored = mapDetailsResponse(type, res);
    cache.putDetails(type, name, JSON.stringify(stored));
    return stored;
  } catch (err) {
    if (err instanceof TmdbRateLimitError || err instanceof TmdbAuthError) throw err;
    return null;
  }
}
