import React, { useState } from 'react';
import { SeasonTab } from '../../components/molecules/SeasonTab';
import { EpisodeRow } from '../../components/organisms/EpisodeRow';
import type { EpisodeData } from '../../components/molecules/EpisodeCard';
import { cleanEpisodeTitle } from '../../../shared/catalog-naming';
import type { Episode } from '../../../shared/types/ipc';
import { DetailPanel } from './DetailExtras';
import { EpisodeWatchToggle } from './WatchControls';
import {
  firstSeasonNumber,
  isWatched,
  positionKey,
  progressOf,
  type PositionMap,
  type SeasonEpisodes as Season,
} from './continue-target';

export interface SeasonEpisodesProps {
  seasons: readonly Season[];
  seriesName: string;
  positions: PositionMap;
  /** Season and episode where the person left off; shown when the page opens. */
  focus?: { season: number; episodeId: number } | null;
  onSelectEpisode?: (episode: Episode) => void;
  /** ✓ of each card: marks one episode watched or not (receives the new state). */
  onToggleEpisode?: (episode: Episode, watched: boolean) => void;
}

function toEpisodeData(ep: Episode, seriesName: string, positions: PositionMap): EpisodeData {
  // The real episode number comes from the DTO's `episode`, never the SQLite id.
  return {
    id: ep.id,
    season: ep.season,
    episode: ep.episode,
    title: cleanEpisodeTitle(ep.name, seriesName, ep.episode),
    thumbnailUrl: ep.cover,
    progress: progressOf(positions.get(positionKey('episode', ep.id))),
  };
}

/**
 * Season tabs and, below them, the episodes of the chosen season in one
 * row with arrows. Until the person picks a season, it follows `focus`
 * (positions are read after the first paint).
 */
export function SeasonEpisodes({
  seasons,
  seriesName,
  positions,
  focus = null,
  onSelectEpisode,
  onToggleEpisode,
}: SeasonEpisodesProps): React.ReactElement {
  const sorted = [...seasons].sort((a, b) => a.seasonNumber - b.seasonNumber);
  // Opens on the lowest season numbered 1 or more; specials (0) only when alone.
  const firstSeason = firstSeasonNumber(sorted) ?? sorted[0]?.seasonNumber ?? 1;
  const [picked, setPicked] = useState<number | null>(null);
  const activeSeason = picked ?? focus?.season ?? firstSeason;
  const current = sorted.find((s) => s.seasonNumber === activeSeason) ?? sorted[0];
  const episodes = [...(current?.episodes ?? [])].sort((a, b) => a.episode - b.episode);
  const focusEpisodeId = picked == null && focus && focus.season === current?.seasonNumber ? focus.episodeId : null;

  return (
    <DetailPanel label="Capítulos">
      <section aria-label="Temporadas">
        {sorted.length > 1 ? (
          <div role="tablist" className="flex gap-2 overflow-x-auto scrollbar-none pb-2 mb-4">
            {sorted.map((season) => (
              <SeasonTab
                key={season.seasonNumber}
                seasonNumber={season.seasonNumber}
                active={season.seasonNumber === current?.seasonNumber}
                episodeCount={season.episodes.length}
                onSelect={() => setPicked(season.seasonNumber)}
              />
            ))}
          </div>
        ) : null}
        <EpisodeRow
          key={current?.seasonNumber ?? 0}
          episodes={episodes.map((ep) => toEpisodeData(ep, seriesName, positions))}
          focusEpisodeId={focusEpisodeId}
          onSelectEpisode={
            onSelectEpisode
              ? (data) => {
                  const original = episodes.find((e) => e.id === data.id);
                  if (original) onSelectEpisode(original);
                }
              : undefined
          }
          renderAction={
            onToggleEpisode
              ? (data) => {
                  const original = episodes.find((e) => e.id === data.id);
                  if (!original) return null;
                  const watched = isWatched(data.progress);
                  return (
                    <EpisodeWatchToggle
                      watched={watched}
                      episode={data.episode}
                      onToggle={() => onToggleEpisode(original, !watched)}
                    />
                  );
                }
              : undefined
          }
        />
      </section>
    </DetailPanel>
  );
}

export default SeasonEpisodes;
