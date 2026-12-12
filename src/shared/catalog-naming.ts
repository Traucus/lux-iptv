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
