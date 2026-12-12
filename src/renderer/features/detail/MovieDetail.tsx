import React from 'react';
import { DetailBackdrop } from '../../components/organisms/DetailBackdrop';
import { DetailHeader } from '../../components/organisms/DetailHeader';
import { Button } from '../../components/atoms/Button';
import type { CatalogItem, EnrichedCatalogItem, TmdbDetails } from '../../../shared/types/ipc';
import { buildDetailView } from './detail-view';
import { CastRow, TmdbAttribution } from './DetailExtras';
import { RelatedRow } from './RelatedRow';
import { movieButtonLabel, type SavedPosition } from './continue-target';

export interface MovieDetailProps {
  item: CatalogItem;
  details?: TmdbDetails | null;
  detailsLoading?: boolean;
  /** Saved playback position of this movie: the button says "Continuar". */
  savedPosition?: SavedPosition;
  /** "Más como esta"; the row is hidden when empty. */
  related?: readonly EnrichedCatalogItem[];
  onPlay?: () => void;
  onOpenTrailer?: (key: string) => void;
  onOpenPerson?: (personId: number) => void;
  /** Favorites control, rendered next to Play. */
  favoriteSlot?: React.ReactNode;
  /** Rendered above the header, over the backdrop (e.g. "Volver"). */
  topSlot?: React.ReactNode;
}

/**
 * MovieDetail — full-screen backdrop, then in order: header (synopsis,
 * genres, runtime, rating, year, trailer), "Más como esta", cast and the
 * TMDB attribution. Without TMDB data it shows the provider data and one
 * notice.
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
  favoriteSlot,
  topSlot,
}: MovieDetailProps): React.ReactElement {
  const view = buildDetailView(item, details, detailsLoading);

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
          overviewTestId="movie-synopsis"
          notice={view.notice}
        >
          {onPlay ? (
            <Button onClick={onPlay} variant="primary" size="lg">
              ▶ {movieButtonLabel(savedPosition)}
            </Button>
          ) : null}
          {view.trailerKey && onOpenTrailer ? (
            <Button onClick={() => onOpenTrailer(view.trailerKey as string)} variant="glass" size="lg">
              Ver tráiler
            </Button>
          ) : null}
          {favoriteSlot}
        </DetailHeader>

        <RelatedRow type="movie" items={related} />
        <CastRow cast={view.cast} onOpenPerson={onOpenPerson} />
        <TmdbAttribution />
      </article>
    </DetailBackdrop>
  );
}

export default MovieDetail;
