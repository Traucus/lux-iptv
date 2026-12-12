import React, { useEffect, useMemo, useRef } from 'react';
import { Spinner } from '../../components/atoms/Spinner';
import { useCatalogInfinite, type CatalogGridFilters } from '../../queries/use-catalog';
import { useEpgNowNext } from '../../queries/use-epg-now-next';
import { groupChannels } from '../live/channel-groups';
import { LiveChannelCard } from '../live/LiveChannelCard';
import { PosterItemCard } from './PosterItemCard';

export interface CatalogGridProps {
  type: 'live' | 'movie' | 'series';
  filters: CatalogGridFilters;
}

/**
 * CatalogGrid — every match from the whole section, loaded from main in
 * pages of 60. The next page loads when the end comes into view; the
 * "Cargar más" button covers environments without IntersectionObserver.
 */
export function CatalogGrid({ type, filters }: CatalogGridProps): React.ReactElement {
  const query = useCatalogInfinite(type, filters);
  const { data, isLoading, error, hasNextPage, isFetchingNextPage, fetchNextPage } = query;
  const sentinel = useRef<HTMLDivElement>(null);

  const items = useMemo(() => data?.pages.flatMap((page) => page.items) ?? [], [data]);
  const total = data?.pages[0]?.total ?? 0;
  const channels = useMemo(() => (type === 'live' ? groupChannels(items) : []), [items, type]);
  const { data: epgByChannel } = useEpgNowNext(type === 'live' ? items.map((item) => item.id) : []);

  useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasNextPage || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting) && !isFetchingNextPage) {
        void fetchNextPage();
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[40vh]">
        <Spinner size="lg" label="Buscando" />
      </div>
    );
  }
  if (error) {
    return <p className="text-red-400">No se pudo cargar el contenido: {(error as Error).message}</p>;
  }
  if (items.length === 0) {
    return <p className="text-gray-400">No hay resultados para esta búsqueda o estos filtros.</p>;
  }

  return (
    <div data-testid="catalog-grid">
      <p className="text-sm text-gray-400 mb-4">
        {total === 1 ? '1 resultado' : `${total} resultados`}
      </p>
      <div className="flex flex-wrap gap-4">
        {type === 'live'
          ? channels.map((channel) => (
              <LiveChannelCard
                key={channel.key}
                group={channel}
                currentProgram={epgByChannel?.get(channel.best.id)?.now?.title ?? null}
              />
            ))
          : items.map((item) => <PosterItemCard key={item.id} type={type} item={item} />)}
      </div>
      <div ref={sentinel} className="h-8" aria-hidden="true" />
      {hasNextPage ? (
        <div className="flex justify-center pb-6">
          <button
            type="button"
            onClick={() => void fetchNextPage()}
            disabled={isFetchingNextPage}
            className="px-4 py-2 rounded-lg bg-glass border border-white/10 text-sm text-gray-200 hover:text-white disabled:opacity-50"
          >
            {isFetchingNextPage ? 'Cargando…' : 'Cargar más'}
          </button>
        </div>
      ) : null}
    </div>
  );
}

export default CatalogGrid;
