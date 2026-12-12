import React from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Spinner } from '../../components/atoms/Spinner';
import { Button } from '../../components/atoms/Button';
import { createLuxAPI } from '../../lib/api';
import { useContentById } from '../../queries/use-catalog';
import { useTmdbDetails } from '../../queries/use-tmdb-details';
import { useRelated } from '../../queries/use-related';
import { usePlaybackPositions } from '../../queries/use-playback-positions';
import { MovieDetail } from './MovieDetail';
import { SeriesDetailView } from './SeriesDetail';
import { FavoriteButton } from './DetailExtras';
import { positionKey, type PositionMap } from './continue-target';
import type { CatalogItem, EnrichedCatalogItem, SeriesDetail } from '../../../shared/types/ipc';

const api = createLuxAPI();
const NO_POSITIONS: PositionMap = new Map();
const NO_ITEMS: EnrichedCatalogItem[] = [];

function isSeriesDetail(value: CatalogItem | SeriesDetail): value is SeriesDetail {
  return typeof (value as SeriesDetail).series !== 'undefined' && Array.isArray((value as SeriesDetail).seasons);
}

function openTrailer(key: string): void {
  void api.app.openTrailer({ key });
}

/**
 * DetailPage — movie or series detail inside the app shell.
 * Routes /content/:type/:id. Type must be movie or series — catalog ids are
 * per-table autoincrement and must never be used to guess content kind.
 * Asks main for the TMDB details (`tmdb:details`) when it opens.
 */
export function DetailPage(): React.ReactElement {
  const { type, id } = useParams<{ type: string; id: string }>();
  const navigate = useNavigate();
  const numericId = id ? Number(id) : NaN;
  const contentType = type === 'movie' || type === 'series' ? type : null;
  const validId = contentType && !Number.isNaN(numericId) ? numericId : null;

  const { data, isLoading, isError, error } = useContentById(contentType ?? 'movie', validId);
  const tmdb = useTmdbDetails(validId != null ? contentType : null, validId);
  const related = useRelated(validId != null ? contentType : null, validId);
  const positions = usePlaybackPositions().data ?? NO_POSITIONS;

  // HashRouter keeps the history index in history.state; without a previous
  // entry (deep link) go to the section instead of leaving the app.
  const goBack = (): void => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) navigate(-1);
    else navigate(contentType === 'series' ? '/series' : '/movies');
  };
  const backButton = (
    <div className="mb-4">
      <Button onClick={goBack} variant="glass" size="sm">
        ← Volver
      </Button>
    </div>
  );

  if (!contentType || validId == null) {
    return <MessageState text="El identificador del contenido no es válido." onHome={() => navigate('/')} />;
  }
  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <Spinner size="lg" label="Cargando ficha" />
      </div>
    );
  }
  if (isError || !data) {
    return (
      <MessageState
        text="No se pudo cargar el contenido."
        detail={(error as Error | null)?.message}
        onHome={() => navigate('/')}
      />
    );
  }

  const details = tmdb.data ?? null;
  const detailsLoading = tmdb.isLoading;
  const relatedItems = related.data?.items ?? NO_ITEMS;
  const openPerson = (personId: number): void => navigate(`/persona/${personId}`);
  // Opening a related title keeps this route with new params: the key gives
  // the new title fresh state (season picked, row scroll).
  const contentKey = `${contentType}:${validId}`;

  if (isSeriesDetail(data)) {
    return (
      <SeriesDetailView
        key={contentKey}
        series={data}
        details={details}
        detailsLoading={detailsLoading}
        positions={positions}
        related={relatedItems}
        onPlay={() => navigate(`/watch/series/${data.series.id}`)}
        onSelectEpisode={(ep) => navigate(`/watch/episode/${ep.id}`)}
        onOpenTrailer={openTrailer}
        onOpenPerson={openPerson}
        favoriteSlot={<FavoriteButton favoriteKey={{ contentType: 'series', name: data.series.name }} />}
        topSlot={backButton}
      />
    );
  }

  const item = data as CatalogItem;
  return (
    <MovieDetail
      key={contentKey}
      item={item}
      details={details}
      detailsLoading={detailsLoading}
      savedPosition={positions.get(positionKey('movie', item.id))}
      related={relatedItems}
      onPlay={() => navigate(`/watch/movie/${item.id}`)}
      onOpenTrailer={openTrailer}
      onOpenPerson={openPerson}
      favoriteSlot={<FavoriteButton favoriteKey={{ contentType: 'movie', name: item.name }} />}
      topSlot={backButton}
    />
  );
}

function MessageState({
  text,
  detail,
  onHome,
}: {
  text: string;
  detail?: string;
  onHome: () => void;
}): React.ReactElement {
  return (
    <div className="flex items-center justify-center min-h-[50vh] px-6">
      <div className="flex flex-col items-center gap-3 text-center">
        <p className="text-red-400 text-lg">{text}</p>
        {detail ? <p className="text-gray-400 text-sm">{detail}</p> : null}
        <Button onClick={onHome} variant="glass">
          Ir al inicio
        </Button>
      </div>
    </div>
  );
}

export default DetailPage;
