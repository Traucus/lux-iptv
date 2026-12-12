import React from 'react';
import { DetailBackdrop } from '../../components/organisms/DetailBackdrop';
import { DetailHeader } from '../../components/organisms/DetailHeader';
import { Button } from '../../components/atoms/Button';
import type { CatalogItem, EnrichedCatalogItem, TmdbDetails } from '../../../shared/types/ipc';
import { buildDetailView, showsTmdbData } from './detail-view';
import { TmdbFooter } from './DetailExtras';
import { InfoPanel } from './InfoPanel';
import { RelatedRow } from './RelatedRow';
import { MarkWatchedButton } from './WatchControls';
import { isWatched, movieButtonLabel, progressOf, type SavedPosition } from './continue-target';

export interface MovieDetailProps {
  item: CatalogItem;
  details?: TmdbDetails | null;
  detailsLoading?: boolean;
  /** Saved playback position of this movie: the button says "Continuar". */
  savedPosition?: SavedPosition;
  /** "Títulos similares"; the row is hidden when empty. */
  related?: readonly EnrichedCatalogItem[];
  onPlay?: () => void;
  onOpenTrailer?: (key: string) => void;
  onOpenPerson?: (personId: number) => void;
  /** "Marcar como vista": receives the new state. Hidden when absent. */
  onToggleWatched?: (watched: boolean) => void;
  /** Favorites control, rendered next to Play. */
  favoriteSlot?: React.ReactNode;
  /** Rendered above the header, over the backdrop (e.g. "Volver"). */
  topSlot?: React.ReactNode;
}

/** "Vista", "En progreso — quedan 40 min" or nothing. */
export function movieCaption(saved: SavedPosition | undefined): string | null {
  const progress = progressOf(saved);
  if (isWatched(progress)) return 'Vista';
  if (!saved || !(saved.position > 0)) return null;
  const left = saved.duration > 0 ? Math.ceil((saved.duration - saved.position) / 60) : 0;
  return left > 0 ? `En progreso — quedan ${left} min` : 'En progreso';
}

/**
 * MovieDetail — full-screen backdrop, then in order: the full-height header
 * (tagline, year, runtime, age rating, votes, genres, synopsis; Reproducir
 * or Continuar, Tráiler, Favoritos, Marcar como vista), "Información" with
 * "Reparto y equipo", and "Títulos similares". Without TMDB data it shows
 * the provider data and one notice.
 */
export function MovieDetail({
  item,
  details,
  detailsLoading = false,
  savedPosition,
  related = [],
  onPlay,
  onOpenTrailer,
  onOpenPerson,
  onToggleWatched,
  favoriteSlot,
  topSlot,
}: MovieDetailProps): React.ReactElement {
  const view = buildDetailView('movie', item, details, detailsLoading);
  const watched = isWatched(progressOf(savedPosition));
  const trailerKey = view.trailerKey;

  return (
    <DetailBackdrop backdropUrl={view.backdropUrl}>
      <article className="flex flex-col gap-6">
        <DetailHeader
          title={view.title}
          tagline={view.tagline}
          meta={view.meta}
          genres={view.genres}
          posterUrl={view.posterUrl}
          posterCaption={movieCaption(savedPosition)}
          overview={view.overview}
          overviewTestId="movie-synopsis"
          notice={view.notice}
          topSlot={topSlot}
        >
          {onPlay ? (
            <Button onClick={onPlay} variant="primary" size="lg">
              ▶ {movieButtonLabel(savedPosition)}
            </Button>
          ) : null}
          {trailerKey && onOpenTrailer ? (
            <Button onClick={() => onOpenTrailer(trailerKey)} variant="glass" size="lg">
              Tráiler
            </Button>
          ) : null}
          {favoriteSlot}
          {onToggleWatched ? <MarkWatchedButton watched={watched} onToggle={() => onToggleWatched(!watched)} /> : null}
        </DetailHeader>

        <InfoPanel rows={view.info} people={view.people} onOpenPerson={onOpenPerson} />
        <RelatedRow type="movie" items={related} />
        <TmdbFooter shown={showsTmdbData(view.hasTmdb, related)} />
      </article>
    </DetailBackdrop>
  );
}

export default MovieDetail;
