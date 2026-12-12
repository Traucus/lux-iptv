import React, { useState } from 'react';
import { Focusable } from '../atoms/Focusable';
import { Badge } from '../atoms/Badge';

/**
 * ChannelCard molecule — presentational card for live TV channels.
 * Receives channel data; onSelect triggers navigation to playback.
 * Shows placeholder letter when logo fails to load.
 *
 * A grouped channel lists its qualities as buttons: the card plays the best
 * one, a quality button plays that entry. The heart toggles the favorite.
 */
export interface ChannelQualityOption {
  id: number;
  label: string;
}

export interface ChannelCardData {
  id: number;
  name: string;
  groupTitle: string | null;
  logo: string | null;
  currentProgram?: string | null;
  qualities?: ChannelQualityOption[];
}

export interface ChannelCardProps {
  channel: ChannelCardData;
  onSelect?: (channel: ChannelCardData) => void;
  onSelectQuality?: (option: ChannelQualityOption) => void;
  favorite?: boolean;
  onToggleFavorite?: () => void;
  className?: string;
}

function stop(event: React.SyntheticEvent): void {
  event.stopPropagation();
}

export function ChannelCard({
  channel,
  onSelect,
  onSelectQuality,
  favorite = false,
  onToggleFavorite,
  className = '',
}: ChannelCardProps): React.ReactElement {
  const [imgFailed, setImgFailed] = useState(false);
  const showLogo = channel.logo && !imgFailed;
  const qualities = channel.qualities ?? [];

  return (
    <Focusable
      onSelect={onSelect ? () => onSelect(channel) : undefined}
      className={`block w-56 flex-shrink-0 ${className}`}
      aria-label={`Canal ${channel.name}`}
    >
      <div className="flex flex-col gap-2 p-3 rounded-xl bg-glass-light border border-white/10 hover:border-primary-500/40 transition-colors">
        <div className="relative aspect-video bg-surface-100 rounded-lg overflow-hidden flex items-center justify-center">
          {showLogo ? (
            <img
              src={channel.logo ?? undefined}
              alt=""
              loading="lazy"
              className="w-full h-full object-contain"
              onError={() => setImgFailed(true)}
            />
          ) : (
            <div className="text-3xl font-bold text-gray-600">{channel.name.charAt(0).toUpperCase()}</div>
          )}
          {onToggleFavorite ? (
            <button
              type="button"
              aria-pressed={favorite}
              aria-label={favorite ? `Quitar ${channel.name} de favoritos` : `Agregar ${channel.name} a favoritos`}
              onClick={(event) => {
                stop(event);
                onToggleFavorite();
              }}
              onKeyDown={stop}
              className={`absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-black/60 flex items-center justify-center ${favorite ? 'text-red-400' : 'text-gray-300 hover:text-white'}`}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill={favorite ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78L12 21.23l8.84-8.84a5.5 5.5 0 0 0 0-7.78z" />
              </svg>
            </button>
          ) : null}
        </div>
        <div className="flex flex-col gap-1">
          <p className="text-sm font-medium text-white truncate">{channel.name}</p>
          {channel.currentProgram ? (
            <p className="text-xs text-gray-400 truncate">{channel.currentProgram}</p>
          ) : channel.groupTitle ? (
            <p className="text-xs text-gray-500 truncate">{channel.groupTitle}</p>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="info">EN VIVO</Badge>
          {qualities.length > 1
            ? qualities.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  aria-label={`Ver ${channel.name} en ${option.label}`}
                  onClick={(event) => {
                    stop(event);
                    onSelectQuality?.(option);
                  }}
                  onKeyDown={stop}
                  className="px-1.5 py-0.5 rounded text-[11px] font-semibold bg-white/10 text-gray-200 hover:bg-primary-500/40"
                >
                  {option.label}
                </button>
              ))
            : null}
        </div>
      </div>
    </Focusable>
  );
}

export default ChannelCard;
