import React from 'react';
import { Spinner } from '../../components/atoms/Spinner';
import { useFavorites } from '../../queries/use-favorites';
import { FavoritesRow } from './FavoritesRow';

/**
 * FavoritesPage — Favoritos: channels, movies and series the person saved,
 * one row per type. A favorite missing from the current list stays visible,
 * disabled, with a note.
 */
export function FavoritesPage(): React.ReactElement {
  const { data, isLoading, error } = useFavorites();
  const items = data?.items ?? [];

  return (
    <div>
      <h1 className="text-2xl font-bold text-white mb-6">Favoritos</h1>
      {isLoading ? (
        <div className="flex items-center justify-center min-h-[40vh]">
          <Spinner size="lg" label="Cargando favoritos" />
        </div>
      ) : error ? (
        <p className="text-red-400">No se pudieron cargar los favoritos: {(error as Error).message}</p>
      ) : items.length === 0 ? (
        <p className="text-gray-400" data-testid="favorites-empty">
          Todavía no agregaste favoritos. Usa el corazón en un canal o el botón «Agregar a favoritos» en una película o serie.
        </p>
      ) : (
        <>
          <FavoritesRow
            title="Canales"
            entries={items.filter((entry) => entry.contentType === 'live')}
            emptyText="Sin canales favoritos."
          />
          <FavoritesRow
            title="Películas"
            entries={items.filter((entry) => entry.contentType === 'movie')}
            emptyText="Sin películas favoritas."
          />
          <FavoritesRow
            title="Series"
            entries={items.filter((entry) => entry.contentType === 'series')}
            emptyText="Sin series favoritas."
          />
        </>
      )}
    </div>
  );
}

export default FavoritesPage;
