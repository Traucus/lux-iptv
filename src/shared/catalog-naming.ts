/**
 * Catalog naming helpers shared by main (ingest, backfill, queries) and the
 * renderer (channel grouping). Pure functions, no I/O.
 */

export const QUALITY_TAGS = ['4K', 'FHD', 'HD', 'HQ', 'SD', 'LQ'] as const;
export type QualityTag = (typeof QUALITY_TAGS)[number];

/** Best first. Used to pick the entry a grouped channel card opens. */
export const QUALITY_ORDER: readonly QualityTag[] = QUALITY_TAGS;

const QUALITY_PATTERNS: ReadonlyArray<[QualityTag, RegExp]> = [
  ['4K', /(?:^|[^a-z0-9])(?:4k|uhd|2160p?)(?![a-z0-9])/i],
  ['FHD', /(?:^|[^a-z0-9])(?:fhd|full\s?hd|1080[pi]?)(?![a-z0-9])/i],
  ['HQ', /(?:^|[^a-z0-9])hq(?![a-z0-9])/i],
  ['LQ', /(?:^|[^a-z0-9])lq(?![a-z0-9])/i],
  ['HD', /(?:^|[^a-z0-9])(?:hd|720p?)(?![a-z0-9])/i],
  ['SD', /(?:^|[^a-z0-9])(?:sd|480p?|576p?)(?![a-z0-9])/i],
];

/** Quality tag written in a catalog name, or null. */
export function qualityFromName(name: string): QualityTag | null {
  for (const [tag, pattern] of QUALITY_PATTERNS) {
    if (pattern.test(name)) return tag;
  }
  return null;
}

/**
 * Year written in a catalog name: "(2019)" anywhere, or a trailing year
 * ("Dune 2021", "Dune - 2021"). Never when the name is only that number
 * ("2012"), and only between 1900 and next year.
 */
export function yearFromName(name: string, now: Date = new Date()): number | null {
  const maxYear = now.getFullYear() + 1;
  const valid = (value: string | undefined): number | null => {
    if (!value) return null;
    const year = Number(value);
    return year >= 1900 && year <= maxYear ? year : null;
  };
  const parenthesized = /\((\d{4})\)/.exec(name);
  if (parenthesized) return valid(parenthesized[1]);
  const trailing = /^(.*\S)[\s\-–_.]+(\d{4})\s*$/.exec(name.trim());
  if (trailing && /[a-z]/i.test(trailing[1] ?? '')) return valid(trailing[2]);
  return null;
}

/**
 * Lower-case, accent-free form of a name for searching: "Pokémon" and
 * "POKEMON" both become "pokemon". Stored in `search_name` (migration 0005).
 */
export function searchKey(value: string): string {
  return value.normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase();
}

// ─── Episode titles ───────────────────────────────────────────────────────────

/** `S01E01`, `s1e1`, `S01 E01` or `1x01`, not glued to a letter or digit. */
const EPISODE_CODE = /(^|[^\p{L}\p{N}])(?:s\d{1,2}\s?e\d{1,3}|\d{1,2}x\d{2,3})(?![\p{L}\p{N}])/giu;
const LEADING_SEPARATORS = /^[\s\-–—:|.·_/]+/u;
// A trailing "." can be the title's own punctuation ("Y ahora qué..."): kept.
const TRAILING_SEPARATORS = /[\s\-–—:|·_/]+$/u;
const REPEATED_SEPARATORS = /\s*([-–—|:])\s*(?:[-–—|:]\s*)+/gu;
const WORD_CHAR = /[\p{L}\p{N}]/u;

function trimSeparators(value: string): string {
  return value.replace(LEADING_SEPARATORS, '').replace(TRAILING_SEPARATORS, '');
}

/**
 * Whether what is left next to the series name lets it go: nothing, a
 * separator ("Dark - Secretos"), or just a space when the name also had an
 * episode code ("Breaking Bad S05E14 Ozymandias"). "Dark matter" keeps it.
 */
function canDropBeside(rest: string, hadCode: boolean, side: 'after' | 'before'): boolean {
  const trimmed = side === 'after' ? rest.trimStart() : rest.trimEnd();
  const edge = side === 'after' ? rest.charAt(0) : rest.charAt(rest.length - 1);
  if (WORD_CHAR.test(edge)) return false;
  if (!trimmed || hadCode) return true;
  const next = side === 'after' ? trimmed.charAt(0) : trimmed.charAt(trimmed.length - 1);
  return /[-–—:|.·_/]/u.test(next);
}

/** `value` without `affix` at its start (case and accents ignored), or null. */
function stripLeading(value: string, affix: string, hadCode: boolean): string | null {
  const key = searchKey(affix);
  for (let end = 1; end <= value.length; end += 1) {
    if (searchKey(value.slice(0, end)) !== key) continue;
    const rest = value.slice(end);
    if (canDropBeside(rest, hadCode, 'after')) return rest;
  }
  return null;
}

/** `value` without `affix` at its end (case and accents ignored), or null. */
function stripTrailing(value: string, affix: string, hadCode: boolean): string | null {
  const key = searchKey(affix);
  for (let start = value.length - 1; start >= 0; start -= 1) {
    if (searchKey(value.slice(start)) !== key) continue;
    const before = value.slice(0, start);
    if (canDropBeside(before, hadCode, 'before')) return before;
  }
  return null;
}

/** Bracketed tags such as "(2014)", "(US)", "[Latino]", one after another. */
const BRACKET_TAGS = /\s*[([][^()[\]]{1,24}[)\]]/gu;
const LEADING_TAGS = /^(?:\s*[([][^()[\]]{1,24}[)\]])+/u;
const ONLY_TAGS = /^(?:\s*[([][^()[\]]{1,24}[)\]])+\s*$/u;
/** Upper-case language or country prefix with a separator: "ES - ", "LAT | ", "EN: ". */
const LANGUAGE_PREFIX = /^\p{Lu}{2,3}\s*[-–—|:]\s*/u;
const ONLY_LANGUAGE = /^\p{Lu}{2,3}$/u;
const LEADING_CODE = /^(?:s\d{1,2}\s?e\d{1,3}|\d{1,2}x\d{2,3})(?![\p{L}\p{N}])/iu;

/** The series name as written, without a "(2005)" year, and without any bracketed tag. */
function seriesCandidates(seriesName: string): string[] {
  const full = seriesName.normalize('NFC').trim();
  const withoutYear = full.replace(/\s*[([]\d{4}[)\]]\s*/g, ' ').trim();
  const withoutTags = full.replace(BRACKET_TAGS, ' ').replace(/\s{2,}/g, ' ').trim();
  return [...new Set([full, withoutYear, withoutTags])].filter((candidate) => WORD_CHAR.test(candidate));
}

/**
 * The name without a leading "ES - " / "LAT | " / "EN: " prefix, but only
 * when what follows starts with the series name or an episode code: a real
 * title such as "CSI: Miami" is not touched.
 */
function withoutLanguagePrefix(name: string, candidates: readonly string[]): string {
  const prefix = LANGUAGE_PREFIX.exec(name);
  if (!prefix) return name;
  const inner = name.slice(prefix[0].length);
  if (LEADING_CODE.test(inner)) return inner;
  if (candidates.some((series) => stripLeading(inner, series, true) !== null)) return inner;
  return name;
}

/**
 * Episode title without what the provider repeats: a language prefix
 * ("ES - "), the series name (case and accents ignored, at the start or
 * end, also without its "(2005)" / "(US)" tags), the bracketed tags right
 * after it, an `SxxEyy` / `NxNN` code and the separators left over.
 * "Capítulo N" when nothing remains, or only a bracketed tag or a language
 * code; the name as it comes (trimmed) when none of that is found.
 * "Avatar: La leyenda de Aang - S01E01 - El muchacho en el iceberg" ->
 * "El muchacho en el iceberg".
 */
export function cleanEpisodeTitle(name: string, seriesName: string, episode: number): string {
  const fallback = `Capítulo ${episode}`;
  const trimmed = name.normalize('NFC').trim();
  if (!trimmed) return fallback;
  const candidates = seriesCandidates(seriesName);
  const original = withoutLanguagePrefix(trimmed, candidates);
  const withoutCode = original.replace(EPISODE_CODE, '$1 ');
  const hadCode = withoutCode !== original;
  let recognized = hadCode || original !== trimmed;
  let rest = trimSeparators(withoutCode);
  // The first form of the series name that matches wins: a shorter form must
  // not cut a second time into the title ("The Office (US)" then "The Office").
  for (const series of candidates) {
    const leading = stripLeading(rest, series, hadCode);
    // Only tags glued to the name ("The Flash (2014) S01E01"): "- (Parte 1)" stays.
    if (leading !== null) rest = trimSeparators(leading.replace(LEADING_TAGS, ''));
    const trailing = stripTrailing(rest, series, hadCode);
    if (trailing !== null) rest = trimSeparators(trailing);
    if (leading === null && trailing === null) continue;
    recognized = true;
    break;
  }
  if (!recognized) return trimmed;
  rest = rest.replace(REPEATED_SEPARATORS, ' $1 ').replace(/\s{2,}/g, ' ').trim();
  if (ONLY_TAGS.test(rest) || ONLY_LANGUAGE.test(rest)) return fallback;
  return WORD_CHAR.test(rest) ? rest : fallback;
}

const GENERIC_EPISODE_NAME = /^\s*(?:episodio|episode|cap[ií]tulo|ep\.?)\s*\d+\s*$/i;

/**
 * True for a placeholder episode name ("Episodio 3", "Episode 3",
 * "Capítulo 3"), which says nothing beyond the number.
 */
export function isGenericEpisodeName(name: string | null | undefined): boolean {
  return !name || !name.trim() || GENERIC_EPISODE_NAME.test(name.normalize('NFC'));
}

/**
 * Name of a live channel without its quality tag or "op2"/"op3" suffix, used
 * to group the entries of one channel inside a category.
 * "AR | AMERICA TV *FHD | op2" -> "AR | AMERICA TV".
 */
export function channelBaseName(name: string): string {
  return name
    .replace(/[|\s]*\bop\s?\d+\b/gi, ' ')
    .replace(/[*[(]?\s*\b(?:4k|uhd|2160p?|fhd|full\s?hd|1080[pi]?|hd|720p?|hq|lq|sd|480p?|576p?)\b\s*[\])]?/gi, ' ')
    .replace(/\s*\*\s*/g, ' ')
    .replace(/[\s|\-–]+$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}
