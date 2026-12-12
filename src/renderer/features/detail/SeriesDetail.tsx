import React, { useState } from 'react';
import { DetailHeader } from '../../components/organisms/DetailHeader';
import { EpisodeGrid } from '../../components/organisms/EpisodeGrid';
import { SeasonTab } from '../../components/molecules/SeasonTab';
import { Button } from '../../components/atoms/Button';
import type { EpisodeData } from '../../components/molecules/EpisodeCard';
import type { Episode, SeriesDetail, TmdbDetails } from '../../../shared/types/ipc';
import { buildDetailView } from './detail-view';
import { CastRow, TmdbAttribution } from './DetailExtras';

export interface SeriesDetailProps {
  series: SeriesDetail;
  details?: TmdbDetails | null;
  detailsLoading?: boolean;
  onPlay?: () => void;
  onSelectEpisode?: (episode: Episode) => void;
  onOpenTrailer?: (key: string) => void;
  favoriteSlot?: React.ReactNode;
}

function toEpisodeData(ep: Episode): EpisodeData {
  // The real episode number comes from the DTO's `episode`, never the SQLite id.
  return {
    id: ep.id,
    season: ep.season,
    episode: ep.episode,
    name: ep.name,
    thumbnailUrl: ep.cover,
    durationSec: null,
    watched: false,
  };
}

/**
 * SeriesDetail — TMDB header (or provider plot and art), season tabs and
 * episode grid, cast and trailer.
 */
export function SeriesDetailView({
  series,
  details,
  detailsLoading = false,
  onPlay,
  onSelectEpisode,
  onOpenTrailer,
  favoriteSlot,
}: SeriesDetailProps): React.ReactElement {
  const sortedSeasons = [...series.seasons].sort((a, b) => a.seasonNumber - b.seasonNumber);
  const [activeSeason, setActiveSeason] = useState<number>(sortedSeasons[0]?.seasonNumber ?? 1);
  const currentSeason = sortedSeasons.find((s) => s.seasonNumber === activeSeason) ?? sortedSeasons[0];
  const seasonCount = sortedSeasons.length;

  const view = buildDetailView(series.series, details, detailsLoading, {
    overview: series.plot ?? null,
    backdropUrl: series.backdropUrl ?? null,
    genres: series.genres ?? [],
    meta: seasonCount > 0 ? [`${seasonCount} temporada${seasonCount === 1 ? '' : 's'}`] : [],
  });

  return (
    <article className="flex flex-col gap-8">
      <DetailHeader
        title={view.title}
        meta={view.meta}
        genres={view.genres}
        backdropUrl={view.backdropUrl}
        posterUrl={view.posterUrl}
        overview={view.overview}
        overviewTestId="series-synopsis"
        notice={view.notice}
      >
        {onPlay ? (
          <Button onClick={onPlay} variant="primary" size="lg">
            ▶ Reproducir
          </Button>
        ) : null}
        {view.trailerKey && onOpenTrailer ? (
          <Button onClick={() => onOpenTrailer(view.trailerKey as string)} variant="glass" size="lg">
            Ver tráiler
          </Button>
        ) : null}
        {favoriteSlot}
      </DetailHeader>

      <section aria-label="Temporadas">
        <div role="tablist" className="flex gap-2 overflow-x-auto scrollbar-none pb-2 mb-4">
          {sortedSeasons.map((season) => (
            <SeasonTab
              key={season.seasonNumber}
              seasonNumber={season.seasonNumber}
              active={season.seasonNumber === activeSeason}
              episodeCount={season.episodes.length}
              onSelect={() => setActiveSeason(season.seasonNumber)}
            />
          ))}
        </div>
        <EpisodeGrid
          episodes={(currentSeason?.episodes ?? []).map(toEpisodeData)}
          onSelectEpisode={
            onSelectEpisode
              ? (ep) => {
                  const original = currentSeason?.episodes.find((e) => e.id === ep.id);
                  if (original) onSelectEpisode(original);
                }
              : undefined
          }
        />
      </section>

      <CastRow cast={view.cast} />
      <TmdbAttribution />
    </article>
  );
}

export default SeriesDetailView;
