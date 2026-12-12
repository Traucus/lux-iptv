import React from 'react';
import { useNavigate } from 'react-router-dom';
import { MoviePosterCard } from '../../components/molecules/MoviePosterCard';
import { SeriesPosterCard } from '../../components/molecules/SeriesPosterCard';
import { toMoviePoster, toSeriesPoster } from '../../lib/catalog-view';
import type { EnrichedCatalogItem } from '../../../shared/types/ipc';

/** Poster card for a movie or series item, opening its detail. */
export function PosterItemCard({
  type,
  item,
}: {
  type: 'movie' | 'series';
  item: EnrichedCatalogItem;
}): React.ReactElement {
  const navigate = useNavigate();
  if (type === 'series') {
    return (
      <SeriesPosterCard
        series={toSeriesPoster(item)}
        onSelect={() => navigate(`/content/series/${item.id}`)}
      />
    );
  }
  return (
    <MoviePosterCard
      movie={toMoviePoster(item)}
      onSelect={() => navigate(`/content/movie/${item.id}`)}
    />
  );
}

export default PosterItemCard;
