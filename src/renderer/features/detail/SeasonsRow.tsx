import React, { useState } from 'react';
import { CategoryRow } from '../../components/molecules/CategoryRow';
import { Focusable } from '../../components/atoms/Focusable';
import { PlaceholderArt } from '../../components/molecules/MoviePosterCard';
import { imageUrl } from '../../lib/catalog-view';
import type { TmdbSeasonSummary } from '../../../shared/types/ipc';
import { DetailPanel } from './DetailExtras';
import { WatchBadge } from './WatchControls';
import { watchCounts, type PositionMap, type SeasonEpisodes } from './continue-target';

export const SEASONS_TITLE = 'Temporadas';

/** Regular seasons ascending, season 0 (specials) last. */
export function seasonDisplayOrder<T extends { seasonNumber: number }>(seasons: readonly T[]): T[] {
  return [...seasons].sort((a, b) => {
    if (a.seasonNumber === 0 || b.seasonNumber === 0) return a.seasonNumber === 0 ? 1 : -1;
    return a.seasonNumber - b.seasonNumber;
  });
}

export function seasonLabel(seasonNumber: number): string {
  return seasonNumber === 0 ? 'Especiales' : `Temporada ${seasonNumber}`;
}

export function episodesLabel(count: number): string {
  return `${count} capítulo${count === 1 ? '' : 's'}`;
}

interface SeasonCardData {
  seasonNumber: number;
  posterUrl: string | null;
  total: number;
  unwatched: number;
}

function SeasonCard({
  season,
  onOpen,
}: {
  season: SeasonCardData;
  onOpen?: (seasonNumber: number) => void;
}): React.ReactElement {
  const [failed, setFailed] = useState(false);
  const label = seasonLabel(season.seasonNumber);
  return (
    <Focusable
      onSelect={onOpen ? () => onOpen(season.seasonNumber) : undefined}
      className="block w-36 flex-shrink-0"
      aria-label={`${label}, ${episodesLabel(season.total)}`}
    >
      <div className="flex flex-col gap-2 p-2 rounded-xl bg-glass-light border border-white/10 hover:border-primary-500/40 transition-colors">
        <div className="relative aspect-[2/3] bg-surface-100 rounded-lg overflow-hidden">
          {season.posterUrl && !failed ? (
            <img src={season.posterUrl} alt="" loading="lazy" className="w-full h-full object-cover" onError={() => setFailed(true)} />
          ) : (
            <PlaceholderArt label={String(season.seasonNumber)} />
          )}
          <WatchBadge total={season.total} unwatched={season.unwatched} className="absolute top-1.5 right-1.5" />
        </div>
        <div className="px-1">
          <p className="text-sm font-medium text-white truncate">{label}</p>
          <p className="text-xs text-gray-400">{episodesLabel(season.total)}</p>
        </div>
      </div>
    </Focusable>
  );
}

export interface SeasonsRowProps {
  /** Provider seasons: what can be played and counted. */
  seasons: readonly SeasonEpisodes[];
  /** TMDB season summaries (posters), matched by season number. */
  tmdbSeasons?: readonly TmdbSeasonSummary[];
  /** Fallback poster when TMDB has none for a season. */
  seriesPosterUrl?: string | null;
  positions: PositionMap;
  onOpenSeason?: (seasonNumber: number) => void;
}

/**
 * Row of season posters for a series with more than one season: "Temporada
 * N", "N capítulos" and ✓ when all are watched, else the unwatched count.
 * Specials (season 0) go last. Opening one goes to the season page.
 */
export function SeasonsRow({
  seasons,
  tmdbSeasons = [],
  seriesPosterUrl = null,
  positions,
  onOpenSeason,
}: SeasonsRowProps): React.ReactElement {
  const cards: SeasonCardData[] = seasonDisplayOrder(seasons).map((season) => {
    const tmdb = tmdbSeasons.find((entry) => entry.seasonNumber === season.seasonNumber);
    const counts = watchCounts(season.episodes, positions);
    return {
      seasonNumber: season.seasonNumber,
      posterUrl: imageUrl(tmdb?.posterUrl) ?? seriesPosterUrl,
      total: counts.total,
      unwatched: counts.unwatched,
    };
  });
  return (
    <DetailPanel label={SEASONS_TITLE}>
      <CategoryRow<SeasonCardData>
        title={SEASONS_TITLE}
        items={cards}
        className="!mb-0"
        itemKey={(card) => card.seasonNumber}
        renderItem={(card) => <SeasonCard season={card} onOpen={onOpenSeason} />}
      />
    </DetailPanel>
  );
}

export default SeasonsRow;
