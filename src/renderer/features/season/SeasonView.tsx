import React from 'react';
import { DetailBackdrop } from '../../components/organisms/DetailBackdrop';
import { Button } from '../../components/atoms/Button';
import type { Episode, TmdbCastMember } from '../../../shared/types/ipc';
import { CastRow, DetailPanel, TmdbFooter } from '../detail/DetailExtras';
import { MarkWatchedButton } from '../detail/WatchControls';
import { episodesLabel, seasonLabel } from '../detail/SeasonsRow';
import type { ContinueTarget } from '../detail/continue-target';
import { SeasonEpisodeCard } from './SeasonEpisodeCard';
import type { SeasonEpisodeView } from './season-view';

export interface SeasonViewProps {
  seriesTitle: string;
  seasonNumber: number;
  /** TMDB season name, else "Temporada N". */
  name: string;
  airYear: number | null;
  overview: string | null;
  posterUrl: string | null;
  backdropUrl: string | null;
  episodes: readonly SeasonEpisodeView[];
  /** Every season of the series, in display order (specials last). */
  seasonNumbers: readonly number[];
  cast: readonly TmdbCastMember[];
  /** Continue / play target restricted to this season. */
  target: ContinueTarget | null;
  onBackToSeries: () => void;
  onOpenSeason: (seasonNumber: number) => void;
  onPlayEpisode: (episode: Episode) => void;
  onToggleEpisode: (episode: Episode, watched: boolean) => void;
  onToggleSeason: (episodes: Episode[], watched: boolean) => void;
  onOpenPerson?: (personId: number) => void;
  /** The page shows TMDB data (season or series): the attribution line goes last. */
  tmdbShown?: boolean;
}

/**
 * SeasonView — season page (fichas v2): compact header (season poster,
 * link back to the series, name, year, episodes and watched counts,
 * overview, Continuar / Reproducir for this season, "Marcar temporada como
 * vista", links to the other seasons), the grid of every episode and the
 * season cast.
 */
export function SeasonView(props: SeasonViewProps): React.ReactElement {
  const { episodes, target, seasonNumber } = props;
  const watchedCount = episodes.filter((entry) => entry.watched).length;
  const allWatched = episodes.length > 0 && watchedCount === episodes.length;
  const meta = [
    props.airYear != null ? String(props.airYear) : null,
    episodesLabel(episodes.length),
    `${watchedCount} ${watchedCount === 1 ? 'visto' : 'vistos'}`,
  ].filter((entry): entry is string => entry != null);

  return (
    <DetailBackdrop backdropUrl={props.backdropUrl}>
      <article className="flex flex-col gap-6">
        <header className="flex items-end gap-6 max-w-5xl p-6 rounded-2xl bg-black/60 backdrop-blur-sm border border-white/10" aria-label={props.name}>
          {props.posterUrl ? (
            <img
              src={props.posterUrl}
              alt={props.name}
              data-role="season-poster"
              className="hidden sm:block w-40 h-60 object-cover rounded-xl border border-white/10 shadow-glass-lg flex-shrink-0"
            />
          ) : null}
          <div className="flex flex-col gap-3 min-w-0">
            <button
              type="button"
              onClick={props.onBackToSeries}
              className="self-start text-sm text-gray-300 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/60 rounded"
            >
              ‹ {props.seriesTitle}
            </button>
            <h1 className="text-display-md font-bold text-white leading-tight">{props.name}</h1>
            <p className="text-base text-gray-300" data-testid="season-meta">{meta.join(' · ')}</p>
            {props.overview ? (
              <p className="text-base leading-relaxed text-gray-100 line-clamp-4" data-testid="season-overview">{props.overview}</p>
            ) : null}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              {target ? (
                <Button variant="primary" size="lg" onClick={() => props.onPlayEpisode(target.episode)}>
                  ▶ {target.label}
                </Button>
              ) : null}
              {episodes.length > 0 ? (
                <MarkWatchedButton
                  watched={allWatched}
                  markLabel="Marcar temporada como vista"
                  watchedLabel="Temporada vista"
                  onToggle={() => props.onToggleSeason(episodes.map((entry) => entry.episode), !allWatched)}
                />
              ) : null}
            </div>
            {props.seasonNumbers.length > 1 ? (
              <nav className="flex flex-wrap gap-2 pt-1" aria-label="Otras temporadas">
                {props.seasonNumbers.map((number) => (
                  <button
                    key={number}
                    type="button"
                    aria-current={number === seasonNumber ? 'page' : undefined}
                    onClick={() => props.onOpenSeason(number)}
                    disabled={number === seasonNumber}
                    className={[
                      'px-3 py-1.5 rounded-lg text-sm border transition-colors',
                      'focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500/60',
                      number === seasonNumber
                        ? 'bg-primary-500 border-transparent text-white'
                        : 'bg-glass border-white/10 text-gray-300 hover:bg-glass-light',
                    ].join(' ')}
                  >
                    {seasonLabel(number)}
                  </button>
                ))}
              </nav>
            ) : null}
          </div>
        </header>

        <DetailPanel label="Capítulos">
          <section aria-label="Capítulos">
            <h2 className="text-lg font-semibold text-white mb-3 px-1">Capítulos</h2>
            {episodes.length === 0 ? (
              <p className="text-sm text-gray-400">No hay capítulos disponibles.</p>
            ) : (
              <div className="grid gap-4 grid-cols-[repeat(auto-fill,minmax(16rem,1fr))]">
                {episodes.map((entry) => (
                  <SeasonEpisodeCard
                    key={entry.episode.id}
                    view={entry}
                    onPlay={() => props.onPlayEpisode(entry.episode)}
                    onToggleWatched={(watched) => props.onToggleEpisode(entry.episode, watched)}
                  />
                ))}
              </div>
            )}
          </section>
        </DetailPanel>

        <CastRow title="Reparto de la temporada" cast={props.cast} onOpenPerson={props.onOpenPerson} />
        <TmdbFooter shown={props.tmdbShown ?? false} />
      </article>
    </DetailBackdrop>
  );
}

export default SeasonView;
