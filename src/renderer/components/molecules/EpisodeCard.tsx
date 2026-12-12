import React, { useState } from 'react';
import { Focusable } from '../atoms/Focusable';

/** From this share of the duration the card shows the watched mark. */
const WATCHED_FROM = 0.9;

/**
 * EpisodeCard — 16:9 card of one episode in the season row: image, "N. title",
 * a bar with the saved progress and a watched mark from 90 %.
 */
export interface EpisodeData {
  id: number;
  season: number;
  /** Real episode number from the provider DTO, never the SQLite id. */
  episode: number;
  /** Clean title (without the series name or the SxxEyy code). */
  title: string;
  thumbnailUrl: string | null;
  /** Share watched, 0 to 1. */
  progress: number;
}

export interface EpisodeCardProps {
  episode: EpisodeData;
  onSelect?: (episode: EpisodeData) => void;
  /**
   * Control shown at the end of the title line (e.g. the ✓ to mark it
   * watched). It sits next to the card, not inside the selectable part, so
   * no control is nested in another.
   */
  action?: React.ReactNode;
  className?: string;
}

export function EpisodeCard({ episode, onSelect, action, className = '' }: EpisodeCardProps): React.ReactElement {
  const card = <EpisodeCardBody episode={episode} onSelect={onSelect} withAction={action != null} className={className} />;
  if (action == null) return card;
  return (
    <div className="relative w-64 flex-shrink-0" data-testid="episode-card">
      {card}
      <div className="absolute bottom-2 right-2">{action}</div>
    </div>
  );
}

function EpisodeCardBody({
  episode,
  onSelect,
  withAction,
  className,
}: {
  episode: EpisodeData;
  onSelect?: (episode: EpisodeData) => void;
  withAction: boolean;
  className: string;
}): React.ReactElement {
  const [imgFailed, setImgFailed] = useState(false);
  const showThumb = episode.thumbnailUrl && !imgFailed;
  const watched = episode.progress >= WATCHED_FROM;
  const percent = Math.round(Math.min(1, Math.max(0, episode.progress)) * 100);

  return (
    <Focusable
      onSelect={onSelect ? () => onSelect(episode) : undefined}
      className={`block w-64 flex-shrink-0 ${className}`}
      aria-label={`Episodio ${episode.episode}: ${episode.title}`}
    >
      <div className="flex flex-col gap-2 p-2 rounded-xl bg-glass-light border border-white/10 hover:border-primary-500/40 transition-colors">
        <div className="relative aspect-video bg-surface-100 rounded-lg overflow-hidden">
          {showThumb ? (
            <img
              src={episode.thumbnailUrl ?? undefined}
              alt=""
              loading="lazy"
              className="w-full h-full object-cover"
              onError={() => setImgFailed(true)}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-gray-600 text-2xl">▶</div>
          )}
          {watched ? (
            <div
              className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-primary-500 flex items-center justify-center"
              data-testid="episode-watched"
              title="Visto"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </div>
          ) : null}
          {percent > 0 ? (
            <div className="absolute inset-x-0 bottom-0 h-1 bg-white/20" aria-hidden="true">
              <div className="h-full bg-primary-500" style={{ width: `${percent}%` }} data-testid="episode-progress" />
            </div>
          ) : null}
        </div>
        <div className={withAction ? 'min-h-8 flex items-center pr-10' : undefined}>
          <p className="min-w-0 px-1 text-sm font-medium text-white truncate" title={episode.title}>
            {`${episode.episode}. ${episode.title}`}
          </p>
        </div>
      </div>
    </Focusable>
  );
}

export default EpisodeCard;
