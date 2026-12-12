import React from 'react';
import { CategoryRow } from '../../components/molecules/CategoryRow';
import { Spinner } from '../../components/atoms/Spinner';
import { useCatalogGrouped } from '../../queries/use-catalog';
import { useEpgNowNext } from '../../queries/use-epg-now-next';
import { groupChannels, type ChannelGroup } from '../live/channel-groups';
import { LiveChannelCard } from '../live/LiveChannelCard';
import { PosterItemCard } from './PosterItemCard';
import type { EnrichedCatalogItem } from '../../../shared/types/ipc';
import { categoryLabel } from './section-state';

/**
 * "Ver todo" for a live row. The count from main is raw entries, while the
 * row shows grouped cards: when the whole category is loaded the grouped
 * count is known (and equals what is shown, so the link hides); otherwise
 * the link stays without a number.
 */
export function liveRowTotal(loaded: number, count: number, cards: number): number | undefined {
  return loaded >= count ? cards : undefined;
}

export interface CatalogRowsProps {
  type: 'live' | 'movie' | 'series';
  emptyText: string;
  onSeeAll: (group: string) => void;
}

/** Rows by category: the section view with no search, filter or category chosen. */
export function CatalogRows({ type, emptyText, onSeeAll }: CatalogRowsProps): React.ReactElement {
  const { data, isLoading, error } = useCatalogGrouped(type, 20);
  const channelIds =
    type === 'live' ? (data?.groups.flatMap((group) => group.items.map((item) => item.id)) ?? []) : [];
  const { data: epgByChannel } = useEpgNowNext(channelIds);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[40vh]">
        <Spinner size="lg" label="Cargando categorías" />
      </div>
    );
  }
  if (error) {
    return <p className="text-red-400">No se pudo cargar el contenido: {(error as Error).message}</p>;
  }
  if (!data?.groups.length) {
    return <p className="text-gray-400">{emptyText}</p>;
  }

  return (
    <div data-testid="catalog-rows">
      {data.groups.map((group) => {
        if (type !== 'live') {
          return (
            <CategoryRow<EnrichedCatalogItem>
              key={group.title}
              title={categoryLabel(group.title)}
              totalCount={group.count}
              items={group.items}
              renderItem={(item) => <PosterItemCard type={type} item={item} />}
              onSeeAll={() => onSeeAll(group.title)}
            />
          );
        }
        const channels = groupChannels(group.items);
        return (
          <CategoryRow<ChannelGroup>
            key={group.title}
            title={categoryLabel(group.title)}
            totalCount={liveRowTotal(group.items.length, group.count, channels.length)}
            items={channels}
            itemKey={(channel) => channel.key}
            renderItem={(channel) => (
              <LiveChannelCard
                group={channel}
                currentProgram={epgByChannel?.get(channel.best.id)?.now?.title ?? null}
              />
            )}
            onSeeAll={() => onSeeAll(group.title)}
          />
        );
      })}
    </div>
  );
}

export default CatalogRows;
