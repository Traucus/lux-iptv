import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Spinner } from '../../components/atoms/Spinner';
import { ListRefreshButton } from '../ingest/ListRefreshButton';
import { useCatalogList } from '../../queries/use-catalog';
import { useEpgNowNext } from '../../queries/use-epg-now-next';

/** EpgPage — Guía: what is on now and next for the first channels. */
export function EpgPage(): React.ReactElement {
  const navigate = useNavigate();
  const { data, isLoading, error } = useCatalogList('live', { limit: 50 });
  const channelIds = data?.items.map((item) => item.id) ?? [];
  const { data: epgByChannel, isPending: epgPending } = useEpgNowNext(channelIds);

  const loading = isLoading || (channelIds.length > 0 && epgPending);

  return (
    <div>
      <ListRefreshButton />
      <h1 className="text-2xl font-bold text-white mb-6">Guía</h1>
      {loading ? (
        <div className="flex items-center justify-center min-h-[50vh]">
          <Spinner size="lg" label="Cargando guía" />
        </div>
      ) : error ? (
        <p className="text-red-400">No se pudo cargar la guía: {(error as Error).message}</p>
      ) : !data?.items.length ? (
        <p className="text-gray-400">No hay canales en la lista.</p>
      ) : (
        <ul className="flex flex-col gap-2" data-testid="epg-now-next-list">
          {data.items.map((channel) => {
            const epg = epgByChannel?.get(channel.id);
            return (
              <li key={channel.id}>
                <button
                  type="button"
                  className="w-full text-left rounded-xl bg-glass-light border border-white/10 hover:border-primary-500/40 px-4 py-3 flex flex-col gap-1"
                  data-testid={`epg-row-${channel.id}`}
                  onClick={() => navigate(`/watch/live/${channel.id}`)}
                >
                  <span className="text-white font-medium">{channel.name}</span>
                  <span className="text-sm text-gray-300 truncate">
                    {epg?.now?.title ?? 'Sin programación'}
                  </span>
                  {epg?.next?.title ? (
                    <span className="text-xs text-gray-500 truncate">A continuación: {epg.next.title}</span>
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default EpgPage;
