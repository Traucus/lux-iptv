import { formatRuntimeMinutes } from '../../lib/catalog-view';
import type { TmdbCastMember, TmdbCrewMember, TmdbDetails } from '../../../shared/types/ipc';

/**
 * Header meta and "Información" rows of the v2 detail (fichas v2). Every
 * value TMDB does not have is left out. Details cached before v2 may lack
 * the new fields until main refetches them: they read as missing.
 */

export interface InfoRow {
  label: string;
  value: string;
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** "★ 7.4 (1.234 votos)"; without votes only the average. */
export function formatVote(average: number | null | undefined, count: number | null | undefined): string | null {
  if (average == null || !Number.isFinite(average)) return null;
  const stars = `★ ${average.toFixed(1)}`;
  if (count == null || !(count > 0)) return stars;
  return `${stars} (${count.toLocaleString('es-CL')} ${count === 1 ? 'voto' : 'votos'})`;
}

/** ISO date ("1999-03-31") as "31 de marzo de 1999". Null when unreadable. */
export function formatReleaseDate(iso: string | null | undefined): string | null {
  const match = iso ? /^(\d{4})-(\d{2})-(\d{2})/.exec(iso) : null;
  if (!match) return null;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString('es-CL', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}

/** "2018–2024"; one year when it started and ended the same year or has no end. */
export function yearRange(first: number | null | undefined, last: number | null | undefined): string | null {
  if (first == null) return last != null ? String(last) : null;
  return last != null && last !== first ? `${first}–${last}` : String(first);
}

function present(values: Array<string | null | undefined>): string[] {
  return values.filter((value): value is string => typeof value === 'string' && value.trim().length > 0);
}

function names(people: readonly TmdbCrewMember[] | undefined): string | null {
  const list = present((people ?? []).map((person) => person.name));
  return list.length > 0 ? list.join(', ') : null;
}

function joined(values: readonly string[] | undefined): string | null {
  const list = present([...(values ?? [])]);
  return list.length > 0 ? list.join(', ') : null;
}

export interface MetaInput {
  tmdb: TmdbDetails | null;
  year: number | null;
}

export function movieMeta({ tmdb, year }: MetaInput): string[] {
  return present([
    year != null ? String(year) : null,
    formatRuntimeMinutes(tmdb?.runtime),
    tmdb?.ageRating,
    formatVote(tmdb?.voteAverage, tmdb?.voteCount),
  ]);
}

export interface SeriesMetaInput extends MetaInput {
  /** Seasons and episodes the provider lists (what can be played). */
  seasonCount: number;
  episodeCount: number;
}

export function seriesMeta({ tmdb, year, seasonCount, episodeCount }: SeriesMetaInput): string[] {
  const episodes = episodeCount > 0 ? episodeCount : (tmdb?.totalEpisodes ?? 0);
  return present([
    yearRange(tmdb?.firstAirYear ?? year, tmdb?.lastAirYear),
    tmdb?.seriesStatus,
    seasonCount > 0 ? plural(seasonCount, 'temporada', 'temporadas') : null,
    episodes > 0 ? plural(episodes, 'capítulo', 'capítulos') : null,
    tmdb?.ageRating,
    formatVote(tmdb?.voteAverage, tmdb?.voteCount),
  ]);
}

function rows(entries: Array<[string, string | null | undefined]>): InfoRow[] {
  return entries
    .filter((entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1].trim().length > 0)
    .map(([label, value]) => ({ label, value }));
}

/** "Información" rows, in the order of the spec; missing ones are left out. */
export function detailInfoRows(kind: 'movie' | 'series', tmdb: TmdbDetails | null): InfoRow[] {
  if (!tmdb) return [];
  const shared: Array<[string, string | null | undefined]> = [
    ['País', joined(tmdb.countries)],
    ['Título original', tmdb.originalTitle],
    ['Idioma original', tmdb.originalLanguage],
  ];
  if (kind === 'movie') {
    return rows([
      ['Dirección', names(tmdb.directors)],
      ['Guion', names(tmdb.writers)],
      ['Estreno', formatReleaseDate(tmdb.releaseDate)],
      ...shared,
    ]);
  }
  return rows([
    ['Creadores', names(tmdb.creators)],
    ['Cadena', joined(tmdb.networks)],
    ['Estado', tmdb.seriesStatus],
    ...shared,
  ]);
}

/**
 * "Reparto y equipo": the cast, then the directors (movie) or creators
 * (series) as people cards with their role.
 */
export function castAndCrew(kind: 'movie' | 'series', tmdb: TmdbDetails | null): TmdbCastMember[] {
  if (!tmdb) return [];
  const crew = kind === 'movie' ? (tmdb.directors ?? []) : (tmdb.creators ?? []);
  const role = kind === 'movie' ? 'Dirección' : 'Creación';
  return [
    ...(tmdb.cast ?? []),
    ...crew.map((person) => ({ id: person.id, name: person.name, character: role, profileUrl: person.profileUrl })),
  ];
}
