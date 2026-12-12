import React, { useState } from 'react';
import { Focusable } from '../../components/atoms/Focusable';
import { EpisodeWatchToggle } from '../detail/WatchControls';
import type { SeasonEpisodeView } from './season-view';

/**
 * One episode of the season page grid: 16:9 image (TMDB still, else the
 * provider cover), name, "Capítulo N · 24 min" or the minutes left, the
 * progress bar, ✓ when watched and a control to mark it.
 */
export function SeasonEpisodeCard({
  view,
  onPlay,
  onToggleWatched,
}: {
  view: SeasonEpisodeView;
  onPlay?: () => void;
  onToggleWatched?: (watched: boolean) => void;
}): React.ReactElement {
  const [failed, setFailed] = useState(false);
  const percent = Math.round(Math.min(1, Math.max(0, view.progress)) * 100);
  const number = view.episode.episode;

  return (
    <div
      className="flex flex-col gap-2 p-2 rounded-xl bg-glass-light border border-white/10 hover:border-primary-500/40 transition-colors"
      data-testid="season-episode"
    >
      <Focusable onSelect={onPlay} className="block" aria-label={`Capítulo ${number}: ${view.title}`}>
        <div className="relative aspect-video bg-surface-100 rounded-lg overflow-hidden">
          {view.imageUrl && !failed ? (
            <img src={view.imageUrl} alt="" loading="lazy" className="w-full h-full object-cover" onError={() => setFailed(true)} />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-gray-600 text-2xl">▶</div>
          )}
          {view.watched ? (
            <span
              className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-primary-500 text-white text-xs font-bold flex items-center justify-center"
              data-testid="episode-watched"
              title="Visto"
            >
              ✓
            </span>
          ) : null}
          {percent > 0 && !view.watched ? (
            <div className="absolute inset-x-0 bottom-0 h-1 bg-white/20" aria-hidden="true">
              <div className="h-full bg-primary-500" style={{ width: `${percent}%` }} data-testid="episode-progress" />
            </div>
          ) : null}
        </div>
      </Focusable>
      <div className="flex items-start gap-2 px-1">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium text-white truncate" title={view.title}>{view.title}</p>
          <p className="text-xs text-gray-400">{view.subtitle}</p>
        </div>
        {onToggleWatched ? (
          <EpisodeWatchToggle watched={view.watched} episode={number} onToggle={() => onToggleWatched(!view.watched)} />
        ) : null}
      </div>
      {view.overview ? <p className="px-1 text-xs text-gray-300 line-clamp-2">{view.overview}</p> : null}
    </div>
  );
}

export default SeasonEpisodeCard;
