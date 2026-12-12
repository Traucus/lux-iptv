import React from 'react';
import { CategoryRow } from '../../components/molecules/CategoryRow';
import { PlaceholderArt } from '../../components/molecules/MoviePosterCard';
import { groupChannels } from '../live/channel-groups';
import { LiveChannelCard } from '../live/LiveChannelCard';
import { PosterItemCard } from '../catalog/PosterItemCard';
import { favoriteId } from '../../queries/use-favorites';
import type { FavoriteEntry } from '../../../shared/types/ipc';

/** A favorite whose title is no longer in the provider list: shown, not playable. */
function UnavailableCard({ entry }: { entry: FavoriteEntry }): React.ReactElement {
  const wide = entry.contentType === 'live';
  return (
    <div
      aria-disabled="true"
      aria-label={`${entry.name} (no disponible)`}
      className={`${wide ? 'w-56' : 'w-44'} flex flex-col gap-2 p-2 rounded-xl bg-glass-light border border-white/10 opacity-50 cursor-not-allowed`}
    >
      <div className={`${wide ? 'aspect-video' : 'aspect-[2/3]'} rounded-lg overflow-hidden`}>
        <PlaceholderArt label={entry.name} />
      </div>
      <div className="px-1">
        <p className="text-sm font-medium text-white truncate">{entry.name}</p>
        <p className="text-xs text-gray-400">No disponible en la lista actual</p>
      </div>
    </div>
  );
}

export function FavoriteCard({ entry }: { entry: FavoriteEntry }): React.ReactElement {
  const item = entry.item;
  if (!item) return <UnavailableCard entry={entry} />;
  if (entry.contentType === 'live') {
    const [group] = groupChannels([item]);
    return group ? <LiveChannelCard group={group} /> : <UnavailableCard entry={entry} />;
  }
  return <PosterItemCard type={entry.contentType} item={item} />;
}

/** FavoritesRow — one row of favorites; hidden when empty. */
export function FavoritesRow({
  title,
  entries,
  emptyText,
}: {
  title: string;
  entries: readonly FavoriteEntry[];
  emptyText?: string;
}): React.ReactElement | null {
  if (entries.length === 0) {
    return emptyText ? (
      <section className="mb-8" aria-label={title}>
        <h2 className="text-lg font-semibold text-white mb-2 px-1">{title}</h2>
        <p className="text-sm text-gray-400 px-1">{emptyText}</p>
      </section>
    ) : null;
  }
  return (
    <CategoryRow<FavoriteEntry>
      title={title}
      items={entries}
      itemKey={(entry) => favoriteId(entry)}
      renderItem={(entry) => <FavoriteCard entry={entry} />}
    />
  );
}

export default FavoritesRow;
