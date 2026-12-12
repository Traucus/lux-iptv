import { imageUrl } from '../../lib/catalog-view';
import { cleanEpisodeTitle, isGenericEpisodeName } from '../../../shared/catalog-naming';
import type { Episode, TmdbSeasonDetails, TmdbSeasonEpisode } from '../../../shared/types/ipc';
import { isWatched, positionKey, progressOf, type PositionMap, type SavedPosition } from '../detail/continue-target';

/** One episode card of the season page: provider episode merged with TMDB. */
export interface SeasonEpisodeView {
  episode: Episode;
  title: string;
  /** "Capítulo 3 · 24 min", "Capítulo 3 · quedan 12 min". */
  subtitle: string;
  overview: string | null;
  imageUrl: string | null;
  /** 0 to 1; a watched mark is 1. */
  progress: number;
  watched: boolean;
}

/**
 * The card name: TMDB's, unless it is generic ("Episodio 3") or missing;
 * then the provider name without the series name or the SxxEyy code.
 */
export function episodeTitle(provider: Episode, tmdbName: string | null | undefined, seriesName: string): string {
  if (tmdbName && !isGenericEpisodeName(tmdbName)) return tmdbName.trim();
  return cleanEpisodeTitle(provider.name, seriesName, provider.episode);
}

/**
 * Time part of the subtitle: the minutes left while in progress (known
 * duration, below 90 %), else the runtime (TMDB, or the saved duration).
 */
export function episodeTime(runtimeMinutes: number | null | undefined, saved: SavedPosition | undefined): string | null {
  const progress = progressOf(saved);
  if (saved && !saved.watched && progress > 0 && !isWatched(progress)) {
    const left = Math.ceil((saved.duration - saved.position) / 60);
    if (left > 0) return `quedan ${left} min`;
  }
  if (runtimeMinutes != null && runtimeMinutes > 0) return `${Math.round(runtimeMinutes)} min`;
  if (saved && saved.duration > 0) return `${Math.round(saved.duration / 60)} min`;
  return null;
}

/** Usable TMDB season: only an enriched one. */
export function usableSeason(season: TmdbSeasonDetails | null | undefined): TmdbSeasonDetails | null {
  return season?.status === 'enriched' ? season : null;
}

/** Provider episodes in order, each matched with TMDB by episode number. */
export function buildSeasonEpisodes(
  episodes: readonly Episode[],
  seriesName: string,
  tmdbSeason: TmdbSeasonDetails | null,
  positions: PositionMap,
): SeasonEpisodeView[] {
  const byNumber = new Map<number, TmdbSeasonEpisode>();
  for (const entry of tmdbSeason?.episodes ?? []) byNumber.set(entry.episodeNumber, entry);
  return [...episodes]
    .sort((a, b) => a.episode - b.episode)
    .map((episode) => {
      const tmdb = byNumber.get(episode.episode);
      const saved = positions.get(positionKey('episode', episode.id));
      const progress = progressOf(saved);
      const time = episodeTime(tmdb?.runtime, saved);
      return {
        episode,
        title: episodeTitle(episode, tmdb?.name, seriesName),
        subtitle: time ? `Capítulo ${episode.episode} · ${time}` : `Capítulo ${episode.episode}`,
        overview: tmdb?.overview?.trim() ? tmdb.overview.trim() : null,
        imageUrl: imageUrl(tmdb?.stillUrl) ?? imageUrl(episode.cover),
        progress,
        watched: isWatched(progress),
      };
    });
}
