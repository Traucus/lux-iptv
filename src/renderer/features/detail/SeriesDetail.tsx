import React from 'react';
import { DetailBackdrop } from '../../components/organisms/DetailBackdrop';
import { DetailHeader } from '../../components/organisms/DetailHeader';
import { Button } from '../../components/atoms/Button';
import type { EnrichedCatalogItem, Episode, SeriesDetail, TmdbDetails } from '../../../shared/types/ipc';
import { buildDetailView } from './detail-view';
import { CastRow, TmdbAttribution } from './DetailExtras';
import { RelatedRow } from './RelatedRow';
import { SeasonEpisodes } from './SeasonEpisodes';
import { continueTarget, type PositionMap } from './continue-target';

const NO_POSITIONS: PositionMap = new Map();

export interface SeriesDetailProps {
  series: SeriesDetail;
  details?: TmdbDetails | null;
  detailsLoading?: boolean;
  /** Saved playback positions (`lux-playback`), keyed `${type}:${id}`. */
  positions?: PositionMap;
  /** "Series parecidas"; the row is hidden when empty. */
  related?: readonly EnrichedCatalogItem[];
  /** Play without a known episode (the series has none listed). */
  onPlay?: () => void;
  onSelectEpisode?: (episode: Episode) => void;
  onOpenTrailer?: (key: string) => void;
  onOpenPerson?: (personId: number) => void;
  favoriteSlot?: React.ReactNode;
  /** Rendered above the header, over the backdrop (e.g. "Volver"). */
  topSlot?: React.ReactNode;
}

/**
 * SeriesDetail — full-screen backdrop, then in order: header (with
 * "Continuar T1 E3" / "Siguiente: T2 E1" / "Reproducir T1 E1"), the
 * episodes of a season in a row, "Series parecidas", cast and attribution.
 */
export function SeriesDetailView({
  series,
  details,
  detailsLoading = false,
  positions = NO_POSITIONS,
  related = [],
  onPlay,
  onSelectEpisode,
  onOpenTrailer,
  onOpenPerson,
  favoriteSlot,
  topSlot,
}: SeriesDetailProps): React.ReactElement {
  const seasonCount = series.seasons.length;
  const target = continueTarget(series.seasons, positions);

  const view = buildDetailView(series.series, details, detailsLoading, {
    overview: series.plot ?? null,
    backdropUrl: series.backdropUrl ?? null,
    genres: series.genres ?? [],
    meta: seasonCount > 0 ? [`${seasonCount} temporada${seasonCount === 1 ? '' : 's'}`] : [],
  });

  const play = target && onSelectEpisode ? () => onSelectEpisode(target.episode) : onPlay;

  return (
    <DetailBackdrop backdropUrl={view.backdropUrl}>
      {topSlot}
      <article className="flex flex-col gap-6">
        <DetailHeader
          title={view.title}
          meta={view.meta}
          genres={view.genres}
          posterUrl={view.posterUrl}
          overview={view.overview}
          overviewTestId="series-synopsis"
          notice={view.notice}
        >
          {play ? (
            <Button onClick={play} variant="primary" size="lg">
              ▶ {target?.label ?? 'Reproducir'}
            </Button>
          ) : null}
          {view.trailerKey && onOpenTrailer ? (
            <Button onClick={() => onOpenTrailer(view.trailerKey as string)} variant="glass" size="lg">
              Ver tráiler
            </Button>
          ) : null}
          {favoriteSlot}
        </DetailHeader>

        <SeasonEpisodes
          seasons={series.seasons}
          seriesName={series.series.name}
          positions={positions}
          focus={target ? { season: target.season, episodeId: target.episode.id } : null}
          onSelectEpisode={onSelectEpisode}
        />
        <RelatedRow type="series" items={related} />
        <CastRow cast={view.cast} onOpenPerson={onOpenPerson} />
        <TmdbAttribution />
      </article>
    </DetailBackdrop>
  );
}

export default SeriesDetailView;
