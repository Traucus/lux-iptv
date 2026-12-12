import React from 'react';
import { CategoryRow } from '../molecules/CategoryRow';
import { EpisodeCard, type EpisodeData } from '../molecules/EpisodeCard';

/**
 * EpisodeRow organism — the episodes of one season in the app's horizontal
 * row with arrows (the same row as Inicio), as 16:9 cards.
 */
export interface EpisodeRowProps {
  title?: string;
  episodes: readonly EpisodeData[];
  onSelectEpisode?: (episode: EpisodeData) => void;
  /** Episode brought into view when the row opens (where the person left off). */
  focusEpisodeId?: number | null;
  /** Control of each card (e.g. the ✓ to mark it watched); see EpisodeCard `action`. */
  renderAction?: (episode: EpisodeData) => React.ReactNode;
  className?: string;
}

export function EpisodeRow({
  title = 'Capítulos',
  episodes,
  onSelectEpisode,
  focusEpisodeId = null,
  renderAction,
  className = '',
}: EpisodeRowProps): React.ReactElement {
  if (episodes.length === 0) {
    return (
      <div className={`text-sm text-gray-400 ${className}`} aria-live="polite">
        No hay episodios disponibles.
      </div>
    );
  }

  const focusIndex = focusEpisodeId == null ? null : episodes.findIndex((ep) => ep.id === focusEpisodeId);

  return (
    <CategoryRow<EpisodeData>
      title={title}
      items={episodes}
      className={`!mb-0 ${className}`}
      scrollToIndex={focusIndex != null && focusIndex >= 0 ? focusIndex : null}
      renderItem={(episode) => (
        <EpisodeCard
          episode={episode}
          onSelect={onSelectEpisode ? () => onSelectEpisode(episode) : undefined}
          action={renderAction?.(episode)}
        />
      )}
    />
  );
}

export default EpisodeRow;
