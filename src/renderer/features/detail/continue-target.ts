import type { Episode } from '../../../shared/types/ipc';

/** A saved playback position (`lux-playback`), as the player writes it. */
export interface SavedPosition {
  position: number;
  duration: number;
  updatedAt: number;
  /** Marked as watched: counts as 100 % everywhere. */
  watched?: boolean;
}

/** Saved positions keyed `${type}:${id}` (`movie:42`, `episode:7`). */
export type PositionMap = ReadonlyMap<string, SavedPosition>;

/** From this share of the duration an episode or movie counts as watched. */
export const WATCHED_RATIO = 0.9;

export interface SeasonEpisodes {
  seasonNumber: number;
  episodes: readonly Episode[];
}

export interface ContinueTarget {
  kind: 'continue' | 'next' | 'play';
  label: string;
  season: number;
  episode: Episode;
}

export function positionKey(type: 'movie' | 'episode', id: number): string {
  return `${type}:${id}`;
}

/** Share watched, 0 to 1. A watched mark is 1; without a known duration it is 0. */
export function progressOf(saved: SavedPosition | undefined): number {
  if (saved?.watched) return 1;
  if (!saved || !(saved.duration > 0) || !(saved.position > 0)) return 0;
  return Math.min(1, saved.position / saved.duration);
}

export function isWatched(progress: number): boolean {
  return progress >= WATCHED_RATIO;
}

/** Every episode in play order: seasons ascending, then episode number. */
export function orderedEpisodes(seasons: readonly SeasonEpisodes[]): Array<{ season: number; episode: Episode }> {
  return [...seasons]
    .sort((a, b) => a.seasonNumber - b.seasonNumber)
    .flatMap((season) =>
      [...season.episodes]
        .sort((a, b) => a.episode - b.episode)
        .map((episode) => ({ season: season.seasonNumber, episode })),
    );
}

/** Season 0 holds the specials: it only counts as a season when it is the only one. */
function hasRegularSeasons(seasons: readonly SeasonEpisodes[]): boolean {
  return seasons.some((season) => season.seasonNumber >= 1 && season.episodes.length > 0);
}

/**
 * Season the series starts at: the lowest numbered 1 or more that has
 * episodes; season 0 (specials) only when it is the only one. Null without
 * episodes.
 */
export function firstSeasonNumber(seasons: readonly SeasonEpisodes[]): number | null {
  const regular = hasRegularSeasons(seasons);
  const candidates = seasons
    .filter((season) => season.episodes.length > 0 && (!regular || season.seasonNumber >= 1))
    .map((season) => season.seasonNumber);
  return candidates.length > 0 ? Math.min(...candidates) : null;
}

type Entry = { season: number; episode: Episode };

function target(kind: ContinueTarget['kind'], entry: Entry): ContinueTarget {
  const code = `T${entry.season} E${entry.episode.episode}`;
  const prefix = kind === 'continue' ? 'Continuar' : kind === 'next' ? 'Siguiente:' : 'Reproducir';
  return { kind, label: `${prefix} ${code}`, season: entry.season, episode: entry.episode };
}

/** The most recently saved entry of `sequence` and its index, or null. */
function mostRecent(sequence: readonly Entry[], positions: PositionMap): { index: number; updatedAt: number } | null {
  let found: { index: number; updatedAt: number } | null = null;
  for (const [index, entry] of sequence.entries()) {
    const saved = positions.get(positionKey('episode', entry.episode.id));
    if (saved && (!found || saved.updatedAt > found.updatedAt)) found = { index, updatedAt: saved.updatedAt };
  }
  return found;
}

/**
 * What the series play button opens. The most recently saved episode of
 * this series decides: below 90 % (or with unknown duration) it continues
 * that episode; from 90 % it opens the next one (the first of the next
 * season too). With nothing saved, or after the very last episode, it plays
 * the first episode: the lowest season numbered 1 or more. Season 0
 * (specials) is a sequence of its own when there are regular seasons: the
 * regular play order never runs into it. Null when the series has no
 * episodes.
 */
export function continueTarget(
  seasons: readonly SeasonEpisodes[],
  positions: PositionMap,
): ContinueTarget | null {
  const regular = hasRegularSeasons(seasons);
  const main = orderedEpisodes(regular ? seasons.filter((s) => s.seasonNumber >= 1) : seasons);
  const specials = regular ? orderedEpisodes(seasons.filter((s) => s.seasonNumber < 1)) : [];
  const first = main[0];
  if (!first) return null;

  const inMain = mostRecent(main, positions);
  const inSpecials = mostRecent(specials, positions);
  const [sequence, last] =
    inSpecials && (!inMain || inSpecials.updatedAt > inMain.updatedAt) ? [specials, inSpecials] : [main, inMain];
  const entry = last ? sequence[last.index] : undefined;
  if (!last || !entry) return target('play', first);
  if (!isEntryWatched(entry, positions)) return target('continue', entry);
  // The next one not watched yet: episodes marked ahead are skipped.
  const next = sequence.slice(last.index + 1).find((candidate) => !isEntryWatched(candidate, positions));
  return next ? target('next', next) : target('play', first);
}

function isEntryWatched(entry: Entry, positions: PositionMap): boolean {
  return isEpisodeWatched(entry.episode, positions);
}

/** Watched at 90 % or more, or marked as watched. */
export function isEpisodeWatched(episode: Episode, positions: PositionMap): boolean {
  return isWatched(progressOf(positions.get(positionKey('episode', episode.id))));
}

/** Episodes and how many of them are watched. */
export function watchCounts(
  episodes: readonly Episode[],
  positions: PositionMap,
): { total: number; watched: number; unwatched: number } {
  const watched = episodes.filter((episode) => isEpisodeWatched(episode, positions)).length;
  return { total: episodes.length, watched, unwatched: episodes.length - watched };
}

/**
 * Movie play button: "Continuar" with a saved position below 90 % (a
 * position with unknown duration counts as below); otherwise "Reproducir".
 */
export function movieButtonLabel(saved: SavedPosition | undefined): string {
  if (!saved || saved.watched || !(saved.position > 0)) return 'Reproducir';
  return isWatched(progressOf(saved)) ? 'Reproducir' : 'Continuar';
}
