import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { createLuxAPI } from '../lib/api';
import type { ErrorCode, TmdbPersonTitlesOutput } from '../../shared/types/ipc';

const api = createLuxAPI();

/** A failed IPC read that keeps main's error code (e.g. AUTH_FAILED). */
export class IpcQueryError extends Error {
  readonly code: ErrorCode;
  /** `details.reason` from main, when it sends one ('no_key', 'key_rejected'). */
  readonly reason: string | null;

  constructor(code: ErrorCode, message: string, details?: unknown) {
    super(message);
    this.name = 'IpcQueryError';
    this.code = code;
    const reason = details && typeof details === 'object' ? (details as { reason?: unknown }).reason : undefined;
    this.reason = typeof reason === 'string' ? reason : null;
  }
}

/**
 * usePersonTitles — a TMDB person (photo, name) and the catalog movies and
 * series where they act. Query key: ['tmdb', 'person', personId]
 */
export function usePersonTitles(personId: number | null): UseQueryResult<TmdbPersonTitlesOutput, IpcQueryError | Error> {
  return useQuery<TmdbPersonTitlesOutput, IpcQueryError | Error>({
    queryKey: ['tmdb', 'person', personId] as const,
    queryFn: async () => {
      if (personId == null) throw new Error('Person required');
      const result = await api.tmdb.personTitles({ personId });
      if (result.error) throw new IpcQueryError(result.error.code, result.error.message, result.error.details);
      return result.data;
    },
    enabled: personId != null,
    retry: false,
  });
}
