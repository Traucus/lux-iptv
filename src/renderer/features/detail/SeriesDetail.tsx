import React from 'react';
import { DetailBackdrop } from '../../components/organisms/DetailBackdrop';
import { DetailHeader } from '../../components/organisms/DetailHeader';
import { Button } from '../../components/atoms/Button';
import type { EnrichedCatalogItem, Episode, SeriesDetail, TmdbDetails } from '../../../shared/types/ipc';
import { buildDetailView, showsTmdbData } from './detail-view';
import { TmdbFooter } from './DetailExtras';
import { InfoPanel } from './InfoPanel';
import { RelatedRow } from './RelatedRow';
import { SeasonEpisodes } from './SeasonEpisodes';
import { SeasonsRow } from './SeasonsRow';
import { MarkWatchedButton, WatchBadge } from './WatchControls';
import {
  continueTarget,
  orderedEpisodes,
  positionKey,
  watchCounts,
  type ContinueTarget,
  type PositionMap,
} from './continue-target';

const NO_POSITIONS: PositionMap = new Map();

export interface SeriesDetailProps {
  series: SeriesDetail;
  details?: TmdbDetails | null;
  detailsLoading?: boolean;
  /** Saved playback positions and watched marks (`lux-playback`), keyed `${type}:${id}`. */
  positions?: PositionMap;
  /** "Títulos similares"; the row is hidden when empty. */
  related?: readonly EnrichedCatalogItem[];
  /** Play without a known episode (the series has none listed). */
  onPlay?: () => void;
  onSelectEpisode?: (episode: Episode) => void;
  onOpenSeason?: (seasonNumber: number) => void;
  onOpenTrailer?: (key: string) => void;
  onOpenPerson?: (personId: number) => void;
  /** "Marcar como vista" for every episode, in play order; receives the new state. */
  onToggleWatched?: (episodes: Episode[], watched: boolean) => void;
  /** ✓ of one episode card in the episode row (single season); receives the new state. */
  onToggleEpisode?: (episode: Episode, watched: boolean) => void;
  favoriteSlot?: React.ReactNode;
  /** Rendered above the header, over the backdrop (e.g. "Volver"). */
  topSlot?: React.ReactNode;
}

/** "Vista" when every episode is watched; "En progreso — T2 · E3" once something is. */
export function seriesCaption(
  counts: { total: number; watched: number; unwatched: number },
  target: ContinueTarget | null,
  started: boolean,
): string | null {
  if (counts.total > 0 && counts.unwatched === 0) return 'Vista';
  if (!target || !started || target.kind === 'play') return null;
  return `En progreso — T${target.season} · E${target.episode.episode}`;
}

/**
 * Seasons the header counts: numbered 1 or more. Season 0 (specials) is
 * still listed in the row as "Especiales", but only counts when it is the
 * only one.
 */
export function headerSeasonCount(seasons: readonly { seasonNumber: number }[]): number {
  const regular = seasons.filter((season) => season.seasonNumber >= 1).length;
  return regular > 0 ? regular : seasons.length;
}

/**
 * SeriesDetail — full-screen backdrop, then in order: the full-height header
 * (years, status, seasons, episodes, age rating, votes; "Continuar T1 E3" /
 * "Siguiente: T2 E1" / "Reproducir T1 E1", Tráiler, Favoritos, Marcar como
 * vista), the seasons row (or the episode row for a single season),
 * "Información" with "Reparto y equipo", and "Títulos similares".
 */
export function SeriesDetailView({
  series,
  details,
  detailsLoading = false,
  positions = NO_POSITIONS,
  related = [],
  onPlay,
  onSelectEpisode,
  onOpenSeason,
  onOpenTrailer,
  onOpenPerson,
  onToggleWatched,
  onToggleEpisode,
  favoriteSlot,
  topSlot,
}: SeriesDetailProps): React.ReactElement {
  const all = orderedEpisodes(series.seasons).map((entry) => entry.episode);
  const target = continueTarget(series.seasons, positions);
  const counts = watchCounts(all, positions);
  const started = all.some((episode) => positions.has(positionKey('episode', episode.id)));
  const allWatched = counts.total > 0 && counts.unwatched === 0;

  const view = buildDetailView('series', series.series, details, detailsLoading, {
    overview: series.plot ?? null,
    backdropUrl: series.backdropUrl ?? null,
    genres: series.genres ?? [],
    seasonCount: headerSeasonCount(series.seasons),
    episodeCount: counts.total,
  });

  const play = target && onSelectEpisode ? () => onSelectEpisode(target.episode) : onPlay;
  const trailerKey = view.trailerKey;
  const tmdbSeasons = details?.status === 'enriched' ? (details.seasons ?? []) : [];

  return (
    <DetailBackdrop backdropUrl={view.backdropUrl}>
      <article className="flex flex-col gap-6">
        <DetailHeader
          title={view.title}
          tagline={view.tagline}
          meta={view.meta}
          genres={view.genres}
          posterUrl={view.posterUrl}
          posterBadge={<WatchBadge total={counts.total} unwatched={counts.unwatched} />}
          posterCaption={seriesCaption(counts, target, started)}
          overview={view.overview}
          overviewTestId="series-synopsis"
          notice={view.notice}
          topSlot={topSlot}
        >
          {play ? (
            <Button onClick={play} variant="primary" size="lg">
              ▶ {target?.label ?? 'Reproducir'}
            </Button>
          ) : null}
          {trailerKey && onOpenTrailer ? (
            <Button onClick={() => onOpenTrailer(trailerKey)} variant="glass" size="lg">
              Tráiler
            </Button>
          ) : null}
          {favoriteSlot}
          {onToggleWatched && counts.total > 0 ? (
            <MarkWatchedButton watched={allWatched} onToggle={() => onToggleWatched(all, !allWatched)} />
          ) : null}
        </DetailHeader>

        {series.seasons.length > 1 ? (
          <SeasonsRow
            seasons={series.seasons}
            tmdbSeasons={tmdbSeasons}
            seriesPosterUrl={view.posterUrl}
            positions={positions}
            onOpenSeason={onOpenSeason}
          />
        ) : (
          <SeasonEpisodes
            seasons={series.seasons}
            seriesName={series.series.name}
            positions={positions}
            focus={target ? { season: target.season, episodeId: target.episode.id } : null}
            onSelectEpisode={onSelectEpisode}
            onToggleEpisode={onToggleEpisode}
          />
        )}
        <InfoPanel rows={view.info} people={view.people} onOpenPerson={onOpenPerson} />
        <RelatedRow type="series" items={related} />
        <TmdbFooter shown={showsTmdbData(view.hasTmdb, related)} />
      </article>
    </DetailBackdrop>
  );
}

export default SeriesDetailView;
