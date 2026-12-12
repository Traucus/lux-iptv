import React from 'react';
import { Button } from '../../components/atoms/Button';

function CheckIcon({ size = 14 }: { size?: number }): React.ReactElement {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

/**
 * Corner badge of a poster: ✓ when everything is watched, else the number
 * of episodes not watched yet. Nothing without episodes.
 */
export function WatchBadge({
  total,
  unwatched,
  className = 'absolute top-2 right-2',
}: {
  total: number;
  unwatched: number;
  className?: string;
}): React.ReactElement | null {
  if (total <= 0) return null;
  if (unwatched <= 0) {
    return (
      <span
        className={`${className} w-7 h-7 rounded-full bg-primary-500 text-white flex items-center justify-center shadow-glass-sm`}
        data-testid="watch-badge"
        data-state="watched"
        title="Visto"
        aria-label="Visto"
      >
        <CheckIcon />
      </span>
    );
  }
  return (
    <span
      className={`${className} min-w-[1.75rem] h-7 px-2 rounded-full bg-black/75 border border-white/20 text-white text-sm font-semibold flex items-center justify-center`}
      data-testid="watch-badge"
      data-state="unwatched"
      title={`${unwatched} sin ver`}
      aria-label={`${unwatched} sin ver`}
    >
      {unwatched}
    </span>
  );
}

/** "Marcar como vista" / "✓ Vista" toggle of the header. */
export function MarkWatchedButton({
  watched,
  onToggle,
  markLabel = 'Marcar como vista',
  watchedLabel = 'Vista',
  disabled = false,
}: {
  watched: boolean;
  onToggle: () => void;
  markLabel?: string;
  watchedLabel?: string;
  disabled?: boolean;
}): React.ReactElement {
  return (
    <Button variant="glass" size="lg" aria-pressed={watched} disabled={disabled} onClick={onToggle}>
      {watched ? (
        <>
          <CheckIcon size={18} /> {watchedLabel}
        </>
      ) : (
        markLabel
      )}
    </Button>
  );
}

/** Small round ✓ control of an episode card (mark / unmark). */
export function EpisodeWatchToggle({
  watched,
  episode,
  onToggle,
}: {
  watched: boolean;
  episode: number;
  onToggle: () => void;
}): React.ReactElement {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={watched}
      aria-label={watched ? `Marcar capítulo ${episode} como no visto` : `Marcar capítulo ${episode} como visto`}
      title={watched ? 'Visto (tocar para desmarcar)' : 'Marcar como visto'}
      className={[
        'w-8 h-8 rounded-full flex items-center justify-center border transition-colors',
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/60',
        watched
          ? 'bg-primary-500 border-transparent text-white'
          : 'bg-black/40 border-white/30 text-gray-300 hover:text-white hover:border-white/60',
      ].join(' ')}
    >
      <CheckIcon />
    </button>
  );
}
