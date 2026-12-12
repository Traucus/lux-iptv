/** TMDB genre ids in Spanish, and the TMDB image CDN URL builder. */

export type TmdbKind = 'movie' | 'tv';
export type TmdbContentType = 'movie' | 'series';

export function kindForType(type: TmdbContentType): TmdbKind {
  return type === 'series' ? 'tv' : 'movie';
}

const MOVIE_GENRES: Readonly<Record<number, string>> = Object.freeze({
  28: 'Acción',
  12: 'Aventura',
  16: 'Animación',
  35: 'Comedia',
  80: 'Crimen',
  99: 'Documental',
  18: 'Drama',
  10751: 'Familia',
  14: 'Fantasía',
  36: 'Historia',
  27: 'Terror',
  10402: 'Música',
  9648: 'Misterio',
  10749: 'Romance',
  878: 'Ciencia ficción',
  10770: 'Película de TV',
  53: 'Suspenso',
  10752: 'Bélica',
  37: 'Western',
});

const TV_GENRES: Readonly<Record<number, string>> = Object.freeze({
  10759: 'Acción y aventura',
  16: 'Animación',
  35: 'Comedia',
  80: 'Crimen',
  99: 'Documental',
  18: 'Drama',
  10751: 'Familia',
  10762: 'Infantil',
  9648: 'Misterio',
  10763: 'Noticias',
  10764: 'Reality',
  10765: 'Ciencia ficción y fantasía',
  10766: 'Telenovela',
  10767: 'Entrevistas',
  10768: 'Guerra y política',
  37: 'Western',
});

/** Spanish name of a TMDB genre id, or null when unknown. */
export function genreName(type: TmdbContentType, id: number): string | null {
  const map = type === 'series' ? TV_GENRES : MOVIE_GENRES;
  return map[id] ?? null;
}

/** Spanish names for the known ids, in the given order; unknown ids dropped. */
export function genreNames(type: TmdbContentType, ids: readonly number[]): string[] {
  const names: string[] = [];
  for (const id of ids) {
    const name = genreName(type, id);
    if (name) names.push(name);
  }
  return names;
}

export const TMDB_IMAGE_BASE_URL = 'https://image.tmdb.org/t/p';
export type TmdbImageSize = 'w185' | 'w300' | 'w342' | 'w500' | 'w780' | 'w1280' | 'original';

/** CDN URL for a stored TMDB image path, or null when there is none. */
export function tmdbImageUrl(path: string | null | undefined, size: TmdbImageSize): string | null {
  const trimmed = path?.trim();
  if (!trimmed || trimmed === '/') return null;
  const normalized = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return `${TMDB_IMAGE_BASE_URL}/${size}${normalized}`;
}
