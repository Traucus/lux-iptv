import React from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Spinner } from '../../components/atoms/Spinner';
import { imageUrl } from '../../lib/catalog-view';
import { useContentById } from '../../queries/use-catalog';
import { useTmdbDetails } from '../../queries/use-tmdb-details';
import { useTmdbSeason } from '../../queries/use-tmdb-season';
import { usePlaybackPositions } from '../../queries/use-playback-positions';
import { useMarkWatched } from '../../queries/use-watched';
import { isSeriesDetail, MessageState } from '../detail/DetailPage';
import { seasonDisplayOrder, seasonLabel } from '../detail/SeasonsRow';
import { continueTarget, type PositionMap } from '../detail/continue-target';
import { buildSeasonEpisodes, usableSeason } from './season-view';
import { SeasonView } from './SeasonView';

const NO_POSITIONS: PositionMap = new Map();

function parseNumber(value: string | undefined, min: number): number | null {
  if (value == null || !/^\d+$/.test(value)) return null;
  const number = Number(value);
  return number >= min ? number : null;
}

/**
 * SeasonPage — /content/series/:id/temporada/:n, inside the app shell.
 * The provider lists the episodes (what plays); `tmdb:season` adds names,
 * stills, runtimes, overview and cast, matched by episode number. Without
 * TMDB (no key, not found, error, still loading) it shows the provider data.
 */
export function SeasonPage(): React.ReactElement {
  const params = useParams<{ id: string; n: string }>();
  const navigate = useNavigate();
  const seriesId = parseNumber(params.id, 1);
  const seasonNumber = parseNumber(params.n, 0);
  const valid = seriesId != null && seasonNumber != null;

  const content = useContentById('series', valid ? seriesId : null);
  const details = useTmdbDetails(valid ? 'series' : null, valid ? seriesId : null);
  const season = useTmdbSeason(valid ? seriesId : null, valid ? seasonNumber : null);
  const positions = usePlaybackPositions().data ?? NO_POSITIONS;
  const markWatched = useMarkWatched();

  if (!valid) {
    return <MessageState text="La temporada no es válida." onHome={() => navigate('/')} />;
  }
  if (content.isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <Spinner size="lg" label="Cargando temporada" />
      </div>
    );
  }
  const data = content.data;
  if (content.isError || !data || !isSeriesDetail(data)) {
    return <MessageState text="No se pudo cargar la serie." onHome={() => navigate('/')} />;
  }
  const provider = data.seasons.find((entry) => entry.seasonNumber === seasonNumber);
  if (!provider) {
    return <MessageState text="Esta temporada no está en tu lista." onHome={() => navigate('/')} />;
  }

  const tmdbSeries = details.data?.status === 'enriched' ? details.data : null;
  const summary = tmdbSeries?.seasons?.find((entry) => entry.seasonNumber === seasonNumber) ?? null;
  const tmdbSeason = usableSeason(season.data);
  const seriesTitle = data.series.name;
  const episodes = buildSeasonEpisodes(provider.episodes, seriesTitle, tmdbSeason, positions);
  const seriesPoster = imageUrl(tmdbSeries?.posterUrl) ?? imageUrl(data.series.cover);

  return (
    <SeasonView
      key={`${seriesId}:${seasonNumber}`}
      seriesTitle={seriesTitle}
      seasonNumber={seasonNumber}
      name={tmdbSeason?.name?.trim() || summary?.name?.trim() || seasonLabel(seasonNumber)}
      airYear={tmdbSeason?.airYear ?? summary?.airYear ?? null}
      overview={tmdbSeason?.overview?.trim() || null}
      posterUrl={imageUrl(tmdbSeason?.posterUrl) ?? imageUrl(summary?.posterUrl) ?? seriesPoster}
      backdropUrl={imageUrl(tmdbSeries?.backdropUrl) ?? imageUrl(data.backdropUrl) ?? seriesPoster}
      episodes={episodes}
      seasonNumbers={seasonDisplayOrder(data.seasons).map((entry) => entry.seasonNumber)}
      cast={tmdbSeason?.cast ?? []}
      target={continueTarget([provider], positions)}
      onBackToSeries={() => navigate(`/content/series/${seriesId}`)}
      onOpenSeason={(number) => navigate(`/content/series/${seriesId}/temporada/${number}`)}
      onPlayEpisode={(episode) => navigate(`/watch/episode/${episode.id}`)}
      onToggleEpisode={(episode, watched) =>
        markWatched.mutate({ keys: [{ type: 'episode', id: episode.id }], watched, bulk: false })
      }
      onToggleSeason={(list, watched) =>
        markWatched.mutate({ keys: list.map((episode) => ({ type: 'episode', id: episode.id })), watched, bulk: true })
      }
      onOpenPerson={(personId) => navigate(`/persona/${personId}`)}
      tmdbShown={tmdbSeason != null || tmdbSeries != null}
    />
  );
}

export default SeasonPage;
