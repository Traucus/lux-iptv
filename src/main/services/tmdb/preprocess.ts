import { yearFromName } from '../../../shared/catalog-naming.js';

export type PreprocessedTitle = {
  /** Title to search on TMDB. Never empty. */
  title: string;
  /** Year written in the name ("(2019)" or trailing), or null. */
  year: number | null;
  /**
   * When the year was a trailing number ("Wonder Woman 1984"), the title with
   * that number kept: it may be part of the title. Null otherwise.
   */
  titleWithYear: string | null;
};

/** Quality, codec, source and language tags that never belong to a title. */
const NOISE_WORDS = [
  '4k', 'uhd', '2160p?', '1080[pi]?', '720p?', '480p?', '576p?', 'fhd', 'full\\s?hd', 'hd', 'sd', 'hq', 'lq',
  'hdr10\\+?', 'hdr', 'dolby\\s?vision', 'x26[45]', 'h\\.?26[45]', 'hevc', 'avc', 'xvid', 'divx',
  'blu-?ray', 'bdrip', 'brrip', 'web-?dl', 'webrip', 'hdtv', 'dvdrip', 'hdrip', 'cam',
  'dts(?:-hd)?', 'aac', 'ac3', 'eac3', 'atmos', 'dd5\\.1', '5\\.1', '7\\.1',
  'remux', 'proper', 'repack', 'unrated', 'imax',
  'latino', 'castellano', 'subtitulado', 'subtitulada', 'sub', 'dual', 'multi', 'lat', 'esp', 'vose',
];
const NOISE_REGEX = new RegExp(`(^|[^\\p{L}\\p{N}])(?:${NOISE_WORDS.join('|')})(?![\\p{L}\\p{N}])`, 'giu');

/** "ES | ", "|LAT| " style provider prefixes. */
const PREFIX_REGEX = /^\s*\|?[A-Z]{2,4}\|\s*|^\s*[A-Z]{2,4}\s*\|\s+/;

function stripQuotes(value: string): string {
  return value
    .replace(/["“”«»]/g, ' ')
    .replace(/(^|\s)['‘’]+/g, '$1')
    .replace(/['‘’]+(?=\s|$)/g, '');
}

function tidy(value: string): string {
  return value
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s\-–|:*.,_]+/, '')
    .replace(/[\s\-–|:*,_]+$/, '')
    .trim();
}

function stripYear(value: string, year: number): string {
  return value
    .replace(new RegExp(`\\(\\s*${year}\\s*\\)`), ' ')
    .replace(new RegExp(`[\\s\\-–_.]+${year}\\s*$`), ' ');
}

/**
 * Cleans a catalog name for a TMDB search: removes quality and codec tags,
 * bracketed groups, quotes, an SxxEyy marker (and what follows), and the
 * year ("(2019)" or trailing). The title is never left empty: "2012" stays
 * "2012" with an unknown year.
 */
export function preprocessTitle(rawName: string): PreprocessedTitle {
  const raw = rawName.normalize('NFC').trim();
  let s = stripQuotes(raw).replace(PREFIX_REGEX, '');
  s = s.replace(/\bS\d{1,2}\s?E\d{1,3}\b.*$/i, ' ');
  s = s.replace(/\[[^\]]*\]/g, ' ');
  // Dotted release names: "The.Matrix.1999" -> "The Matrix 1999".
  if (!/\s/.test(s)) s = s.replace(/[._]+/g, ' ');
  s = s.replace(/_+/g, ' ');
  s = tidy(s.replace(NOISE_REGEX, '$1 '));

  const year = yearFromName(s);
  const parenthesized = year !== null && new RegExp(`\\(\\s*${year}\\s*\\)`).test(s);
  if (year !== null) {
    const withoutYear = tidy(stripYear(s, year));
    if (withoutYear.length > 0) s = withoutYear;
  }
  // Other parenthesized notes ("(Extended)", "(LAT)") go once the year is out.
  const withoutNotes = tidy(s.replace(/\([^)]*\)/g, ' '));
  if (withoutNotes.length > 0) s = withoutNotes;

  const title = s.length > 0 ? s : tidy(stripQuotes(raw)) || raw;
  const knownYear = year !== null && title !== String(year) ? year : null;
  return {
    title,
    year: knownYear,
    titleWithYear: knownYear !== null && !parenthesized ? `${title} ${knownYear}` : null,
  };
}
