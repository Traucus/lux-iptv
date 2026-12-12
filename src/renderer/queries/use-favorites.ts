import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';
import { createLuxAPI } from '../lib/api';
import type { FavoriteKey, FavoritesListOutput } from '../../shared/types/ipc';

const api = createLuxAPI();

function unwrap<T>(result: { data?: T; error?: { code: string; message: string } }): T {
  if (result.error) throw new Error(`${result.error.code}: ${result.error.message}`);
  return result.data as T;
}

/** Favorites are keyed by content type and name until stable identity exists (C07). */
export function favoriteId(key: FavoriteKey): string {
  return `${key.contentType}:${key.name}`;
}

/** useFavorites — every favorite with its current catalog row. Query key: ['favorites', 'list'] */
export function useFavorites(): UseQueryResult<FavoritesListOutput> {
  return useQuery<FavoritesListOutput>({
    queryKey: ['favorites', 'list'] as const,
    queryFn: async () => unwrap(await api.favorites.list()),
  });
}

/** Set of `type:name` keys, to light many cards from one read. */
export function useFavoriteKeys(): Set<string> {
  const { data } = useFavorites();
  return new Set((data?.items ?? []).map(favoriteId));
}

/** useIsFavorite — one item (detail page). Query key: ['favorites', 'has', type, name] */
export function useIsFavorite(key: FavoriteKey | null): UseQueryResult<boolean> {
  return useQuery<boolean>({
    queryKey: ['favorites', 'has', key?.contentType ?? null, key?.name ?? null] as const,
    queryFn: async () => {
      if (!key) return false;
      return unwrap(await api.favorites.has(key));
    },
    enabled: key != null,
  });
}

/** useToggleFavorite — adds or removes, then refreshes every favorites read. */
export function useToggleFavorite(): UseMutationResult<{ favorite: boolean }, Error, FavoriteKey> {
  const qc = useQueryClient();
  return useMutation<{ favorite: boolean }, Error, FavoriteKey>({
    mutationFn: async (key) => unwrap(await api.favorites.toggle(key)),
    onSuccess: (data, key) => {
      qc.setQueryData(['favorites', 'has', key.contentType, key.name], data.favorite);
      void qc.invalidateQueries({ queryKey: ['favorites'] });
    },
  });
}
