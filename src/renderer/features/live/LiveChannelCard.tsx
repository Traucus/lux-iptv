import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ChannelCard } from '../../components/molecules/ChannelCard';
import { favoriteId, useFavoriteKeys, useToggleFavorite } from '../../queries/use-favorites';
import { posterImage } from '../../lib/catalog-view';
import type { ChannelGroup } from './channel-groups';

export interface LiveChannelCardProps {
  group: ChannelGroup;
  currentProgram?: string | null;
}

/**
 * LiveChannelCard — a channel (possibly several qualities) wired to playback
 * and favorites. The card plays the best entry; a quality plays that entry.
 * The favorite is stored under the best entry's provider name.
 */
export function LiveChannelCard({ group, currentProgram = null }: LiveChannelCardProps): React.ReactElement {
  const navigate = useNavigate();
  const favoriteKeys = useFavoriteKeys();
  const toggle = useToggleFavorite();
  const favorite = group.entries.some((entry) =>
    favoriteKeys.has(favoriteId({ contentType: 'live', name: entry.item.name })),
  );
  const favoriteName =
    group.entries.find((entry) => favoriteKeys.has(favoriteId({ contentType: 'live', name: entry.item.name })))
      ?.item.name ?? group.best.name;

  return (
    <ChannelCard
      channel={{
        id: group.best.id,
        name: group.name,
        groupTitle: group.best.groupTitle,
        logo: posterImage(group.best),
        currentProgram,
        qualities: group.entries.map((entry) => ({ id: entry.item.id, label: entry.label })),
      }}
      onSelect={() => navigate(`/watch/live/${group.best.id}`)}
      onSelectQuality={(option) => navigate(`/watch/live/${option.id}`)}
      favorite={favorite}
      onToggleFavorite={() => toggle.mutate({ contentType: 'live', name: favoriteName })}
    />
  );
}

export default LiveChannelCard;
