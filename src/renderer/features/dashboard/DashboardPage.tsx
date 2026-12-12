import React from 'react';
import { useNavigate } from 'react-router-dom';
import { FeaturedBanner, type FeaturedSlide } from '../../components/organisms/FeaturedBanner';
import { CategoryRow } from '../../components/molecules/CategoryRow';
import { MoviePosterCard } from '../../components/molecules/MoviePosterCard';
import { Spinner } from '../../components/atoms/Spinner';
import { bannerImage, displayYear, toMoviePoster } from '../../lib/catalog-view';
import { useDashboardData } from './useDashboardData';
import { ListRefreshButton } from '../ingest/ListRefreshButton';
import { useTmdbKey } from '../../queries/use-tmdb-key';
import { useEpgNowNext } from '../../queries/use-epg-now-next';
import { groupChannels, type ChannelGroup } from '../live/channel-groups';
import { LiveChannelCard } from '../live/LiveChannelCard';
import { PosterItemCard } from '../catalog/PosterItemCard';
import { FavoritesRow } from '../favorites/FavoritesRow';
import { DegradedHero, ErrorState, TmdbRequiredBanner } from './DashboardStates';
import type { EnrichedCatalogItem } from '../../../shared/types/ipc';

function detailPath(item: EnrichedCatalogItem): string {
  return item.contentType === 'series' ? `/content/series/${item.id}` : `/content/movie/${item.id}`;
}

function toSlide(item: EnrichedCatalogItem): FeaturedSlide {
  return {
    key: `${item.contentType}:${item.id}`,
    data: {
      title: item.name,
      year: displayYear(item),
      genres: item.genres,
      synopsis: item.overview,
      rating: item.voteAverage,
    },
    backdropUrl: bannerImage(item),
  };
}

/**
 * DashboardPage — Inicio: rotating banner with the newest movies and series,
 * then Continuar viendo, recent movies, recent series, Favoritos and Canales.
 * With nothing to show it offers to add a source.
 */
export function DashboardPage(): React.ReactElement {
  const navigate = useNavigate();
  const data = useDashboardData();
  const { data: hasTmdbKey } = useTmdbKey();
  const channels = groupChannels(data.liveChannels);
  const { data: epgByChannel } = useEpgNowNext(data.liveChannels.map((item) => item.id));

  const isEmpty =
    data.featured.length === 0 &&
    data.continueWatching.length === 0 &&
    data.recentMovies.length === 0 &&
    data.recentSeries.length === 0 &&
    data.liveChannels.length === 0;

  const playFeatured = (index: number): void => {
    const item = data.featured[index];
    if (!item) return;
    navigate(item.contentType === 'series' ? detailPath(item) : `/watch/movie/${item.id}`);
  };
  const openFeatured = (index: number): void => {
    const item = data.featured[index];
    if (item) navigate(detailPath(item));
  };

  return (
    <div>
      <ListRefreshButton />
      {data.loading ? (
        <div className="flex items-center justify-center min-h-[50vh]">
          <Spinner size="lg" label="Cargando inicio" />
        </div>
      ) : data.error ? (
        <ErrorState message={data.error.message} onRetry={() => window.location.reload()} />
      ) : (
        <div className="flex flex-col gap-8">
          {hasTmdbKey === false ? <TmdbRequiredBanner onAddKey={() => navigate('/ingest')} /> : null}
          {isEmpty ? (
            <DegradedHero onAddSource={() => navigate('/ingest')} />
          ) : data.featured.length > 0 ? (
            <FeaturedBanner
              slides={data.featured.map(toSlide)}
              onPlay={playFeatured}
              onMoreInfo={openFeatured}
            />
          ) : null}

          <div>
            <CategoryRow<EnrichedCatalogItem>
              title="Continuar viendo"
              items={data.continueWatching}
              itemKey={(item) => `${item.contentType}:${item.id}`}
              renderItem={(item) => (
                <MoviePosterCard
                  movie={toMoviePoster(item)}
                  onSelect={() =>
                    navigate(item.contentType === 'episode' ? `/watch/episode/${item.id}` : `/content/movie/${item.id}`)
                  }
                />
              )}
            />
            <CategoryRow<EnrichedCatalogItem>
              title="Películas agregadas recientemente"
              items={data.recentMovies}
              renderItem={(item) => <PosterItemCard type="movie" item={item} />}
              onSeeAll={() => navigate('/movies?sort=recent')}
            />
            <CategoryRow<EnrichedCatalogItem>
              title="Series agregadas recientemente"
              items={data.recentSeries}
              renderItem={(item) => <PosterItemCard type="series" item={item} />}
              onSeeAll={() => navigate('/series?sort=recent')}
            />
            <FavoritesRow title="Favoritos" entries={data.favorites} />
            <CategoryRow<ChannelGroup>
              title="Canales"
              items={channels}
              itemKey={(channel) => channel.key}
              renderItem={(channel) => (
                <LiveChannelCard
                  group={channel}
                  currentProgram={epgByChannel?.get(channel.best.id)?.now?.title ?? null}
                />
              )}
              onSeeAll={() => navigate('/live')}
            />
          </div>
        </div>
      )}
    </div>
  );
}

export default DashboardPage;
