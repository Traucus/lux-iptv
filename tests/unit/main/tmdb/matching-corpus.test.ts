import { describe, it, expect } from 'vitest';
import { preprocessTitle } from '../../../../src/main/services/tmdb/preprocess';
import { pickMatch } from '../../../../src/main/services/tmdb/matcher';
import {
  TITLE_SIMILARITY_THRESHOLD,
  titleSimilarity,
} from '../../../../src/main/services/tmdb/similarity';
import type { TmdbSearchResult } from '../../../../src/main/services/tmdb/client';

/**
 * Corpus of provider names (as they come in real lists: Spanish titles,
 * accents, "The", punctuation, quality tags, years) against plausible TMDB
 * es-MX search results. It fixes the threshold: 0.8 accepts every true pair
 * below and rejects every false one. 0.7 would accept "It" vs "It Follows"
 * style one-word overlaps (Dice 0.67); 0.9 would reject subtitle drops like
 * "Star Wars Una Nueva Esperanza" vs "Star Wars: Episodio IV - Una nueva
 * esperanza" (0.83).
 */

const r = (id: number, title: string, date: string, original?: string): TmdbSearchResult => ({
  id,
  title,
  original_title: original ?? title,
  release_date: date,
  vote_average: 0,
  vote_count: 0,
});

type Case = { name: string; results: TmdbSearchResult[]; expected: number | null };

const CORPUS: Case[] = [
  { name: 'Ad Astra (2019) 4K', results: [r(1, 'Ad Astra: Hacia las estrellas', '2019-09-17', 'Ad Astra'), r(2, 'Ad Astra', '2015-01-01')], expected: 1 },
  { name: 'El Padrino (1972)', results: [r(3, 'El padrino', '1972-03-14', 'The Godfather')], expected: 3 },
  { name: 'The Godfather 1972 FHD', results: [r(3, 'El padrino', '1972-03-14', 'The Godfather')], expected: 3 },
  { name: 'Rapidos y Furiosos 9 (2021)', results: [r(4, 'Rápidos y furiosos 9', '2021-05-19', 'F9')], expected: 4 },
  { name: 'Spiderman: Sin Camino a Casa', results: [r(5, 'Spider-Man: Sin camino a casa', '2021-12-15', 'Spider-Man: No Way Home')], expected: 5 },
  { name: 'Avengers Endgame [1080p]', results: [r(6, 'Avengers: Endgame', '2019-04-24')], expected: 6 },
  { name: 'Matrix (1999)', results: [r(7, 'Matrix', '1999-03-30', 'The Matrix')], expected: 7 },
  { name: 'The Matrix', results: [r(7, 'Matrix', '1999-03-30', 'The Matrix')], expected: 7 },
  { name: 'Coco 4K', results: [r(8, 'Coco', '2017-10-27')], expected: 8 },
  { name: 'Amélie (2001)', results: [r(9, 'Amélie', '2001-04-25', 'Le Fabuleux Destin d’Amélie Poulain')], expected: 9 },
  { name: 'Amelie', results: [r(9, 'Amélie', '2001-04-25')], expected: 9 },
  { name: 'Star Wars Una Nueva Esperanza', results: [r(10, 'Star Wars: Episodio IV - Una nueva esperanza', '1977-05-25', 'Star Wars')], expected: 10 },
  { name: '"Sr." (2023)', results: [r(11, 'Sr. y Sra. Smith', '2005-06-07', 'Mr. & Mrs. Smith'), r(12, 'Sr.', '2022-11-04', 'Mr.')], expected: 12 },
  { name: 'Sr.', results: [r(11, 'Sr. y Sra. Smith', '2005-06-07', 'Mr. & Mrs. Smith')], expected: null },
  { name: 'Mr. & Mrs. Smith', results: [r(11, 'Sr. y Sra. Smith', '2005-06-07', 'Mr. & Mrs. Smith')], expected: 11 },
  { name: 'Frozen II (2019)', results: [r(13, 'Frozen: Una aventura congelada', '2013-11-27', 'Frozen'), r(14, 'Frozen 2', '2019-11-20', 'Frozen II')], expected: 14 },
  { name: 'Frozen', results: [r(14, 'Frozen 2', '2019-11-20', 'Frozen II')], expected: null },
  { name: 'Scary Movie 4', results: [r(15, 'Scary Movie 3', '2003-10-24')], expected: null },
  { name: 'Rocky II', results: [r(16, 'Rocky II', '1979-06-15')], expected: 16 },
  { name: 'It (2017)', results: [r(17, 'It Follows', '2014-05-17'), r(18, 'It (Eso)', '2017-09-05', 'It')], expected: 18 },
  { name: 'Dune 2021', results: [r(19, 'Dune', '1984-12-14'), r(20, 'Duna', '2021-09-15', 'Dune')], expected: 20 },
  { name: 'Dune (2021)', results: [r(21, 'Dune: Parte dos', '2024-02-27', 'Dune: Part Two')], expected: null },
  { name: '2012', results: [r(22, '2012', '2009-10-10')], expected: 22 },
  { name: 'Ratatouile', results: [r(23, 'Ratatouille', '2007-06-22')], expected: 23 },
  { name: 'Harry Potter y la Piedra Filosofal', results: [r(24, 'Harry Potter y la piedra filosofal', '2001-11-16', "Harry Potter and the Philosopher's Stone")], expected: 24 },
  { name: 'Harry Potter y la Camara Secreta', results: [r(24, 'Harry Potter y la piedra filosofal', '2001-11-16')], expected: null },
  { name: 'Ocean\'s Eleven (2001)', results: [r(25, 'La gran estafa', '2001-12-07', "Ocean's Eleven")], expected: 25 },
  { name: 'La La Land', results: [r(26, 'La La Land: Una historia de amor', '2016-11-29', 'La La Land')], expected: 26 },
  { name: 'Los Increibles 2 (2018) 4K', results: [r(27, 'Los Increíbles', '2004-10-27'), r(28, 'Los Increíbles 2', '2018-06-14', 'Incredibles 2')], expected: 28 },
  { name: 'Batman', results: [r(29, 'Batwoman', '2019-10-06')], expected: null },
  { name: 'Interestelar (2014) LATINO', results: [r(30, 'Interestelar', '2014-11-05', 'Interstellar')], expected: 30 },
  { name: 'Volver al Futuro (1985)', results: [r(31, 'Volver al futuro', '1985-07-03', 'Back to the Future')], expected: 31 },
  { name: 'Titanic (1997)', results: [r(32, 'Titanic', '1953-04-16'), r(33, 'Titanic', '1997-11-18')], expected: 33 },
];

describe('TMDB matching corpus', () => {
  it.each(CORPUS.map((c) => [c.name, c.expected, c] as const))('%s -> %s', (_name, expected, c) => {
    const { title, year } = preprocessTitle(c.name);
    expect(pickMatch(c.results, title, year)?.id ?? null).toBe(expected);
  });

  it('never looks at the rating: a 3.1 with 4 votes is accepted', () => {
    const low = { ...r(40, 'Película Rara', '2020-01-01'), vote_average: 3.1, vote_count: 4 };
    expect(pickMatch([low], 'Película Rara', 2020)?.id).toBe(40);
  });

  it('rejects "Mr. & Mrs. Smith" for "Sr."', () => {
    expect(titleSimilarity('Sr.', 'Mr. & Mrs. Smith')).toBeLessThan(TITLE_SIMILARITY_THRESHOLD);
  });

  it('only looks at the top 5 results', () => {
    const results = [1, 2, 3, 4, 5].map((n) => r(n, `Otra ${n}`, '2000-01-01'));
    results.push(r(6, 'Coco', '2017-01-01'));
    expect(pickMatch(results, 'Coco', null)).toBeNull();
  });

  it('accepts a year one off and rejects two off', () => {
    expect(pickMatch([r(1, 'Coco', '2018-01-01')], 'Coco', 2017)?.id).toBe(1);
    expect(pickMatch([r(1, 'Coco', '2019-01-01')], 'Coco', 2017)).toBeNull();
    expect(pickMatch([r(1, 'Coco', '')], 'Coco', 2017)?.id).toBe(1);
  });
});
