import React from 'react';
import { DetailHeader } from '../../components/organisms/DetailHeader';
import { Button } from '../../components/atoms/Button';
import type { CatalogItem, TmdbDetails } from '../../../shared/types/ipc';
import { buildDetailView } from './detail-view';
import { CastRow, TmdbAttribution } from './DetailExtras';

export interface MovieDetailProps {
  item: CatalogItem;
  details?: TmdbDetails | null;
  detailsLoading?: boolean;
  onPlay?: () => void;
  onOpenTrailer?: (key: string) => void;
  /** Favorites control, rendered next to Play. */
  favoriteSlot?: React.ReactNode;
}

/**
 * MovieDetail — large backdrop, synopsis, genres, runtime, rating, year,
 * cast and trailer from TMDB (via main). Without TMDB data it shows the
 * provider data and one notice.
 */
export function MovieDetail({
  item,
  details,
  detailsLoading = false,
  onPlay,
  onOpenTrailer,
  favoriteSlot,
}: MovieDetailProps): React.ReactElement {
  const view = buildDetailView(item, details, detailsLoading);

  return (
    <article className="flex flex-col gap-8">
      <DetailHeader
        title={view.title}
        meta={view.meta}
        genres={view.genres}
        backdropUrl={view.backdropUrl}
        posterUrl={view.posterUrl}
        overview={view.overview}
        overviewTestId="movie-synopsis"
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

      <CastRow cast={view.cast} />
      <TmdbAttribution />
    </article>
  );
}

export default MovieDetail;
