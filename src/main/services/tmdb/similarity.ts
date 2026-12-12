/**
 * Title similarity used to accept a TMDB search result.
 *
 * Both titles are normalized (lowercase, accents removed, "&" and "y"/"and"
 * dropped, punctuation to spaces, leading article removed). The score is the
 * best of:
 *   - 1 when the normalized titles are equal, also ignoring spaces
 *     ("Spiderman" vs "Spider-Man");
 *   - token Dice coefficient (word overlap);
 *   - character-bigram Dice over the titles without spaces (typos), only
 *     when both titles carry the same numbers.
 * Titles with different numbers ("Scary Movie 3" vs "Scary Movie 4") score 0:
 * a sequel is a different work. A number on one side only ("Frozen" vs
 * "Frozen II") leaves the word score alone to decide.
 */

/** Accept threshold. See tests/unit/main/tmdb/matching-corpus.test.ts. */
export const TITLE_SIMILARITY_THRESHOLD = 0.8;

const LEADING_ARTICLES = new Set(['the', 'a', 'an', 'el', 'la', 'los', 'las', 'le', 'les', 'il', 'lo']);
const CONNECTIVES = new Set(['and', 'y', 'e']);
const ROMAN: Readonly<Record<string, string>> = {
  ii: '2', iii: '3', iv: '4', v: '5', vi: '6', vii: '7', viii: '8', ix: '9', x: '10',
};

export function normalizeTitle(value: string): string[] {
  const plain = value
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’`]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
  const tokens = plain.split(' ').filter((t) => t.length > 0 && !CONNECTIVES.has(t));
  if (tokens.length > 1 && LEADING_ARTICLES.has(tokens[0] ?? '')) tokens.shift();
  return tokens.map((t) => ROMAN[t] ?? t);
}

function numbersOf(tokens: readonly string[]): string {
  return tokens
    .filter((t) => /^\d+$/.test(t))
    .map((t) => String(Number(t)))
    .sort()
    .join(',');
}

function dice<T>(a: readonly T[], b: readonly T[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const counts = new Map<T, number>();
  for (const item of a) counts.set(item, (counts.get(item) ?? 0) + 1);
  let shared = 0;
  for (const item of b) {
    const n = counts.get(item) ?? 0;
    if (n > 0) {
      shared++;
      counts.set(item, n - 1);
    }
  }
  return (2 * shared) / (a.length + b.length);
}

function bigrams(value: string): string[] {
  const out: string[] = [];
  for (let i = 0; i < value.length - 1; i++) out.push(value.slice(i, i + 2));
  return out;
}

/** Similarity in [0, 1] between a catalog title and a TMDB title. */
export function titleSimilarity(a: string, b: string, strictNumbers = false): number {
  const ta = normalizeTitle(a);
  const tb = normalizeTitle(b);
  if (ta.length === 0 || tb.length === 0) return 0;
  const na = numbersOf(ta);
  const nb = numbersOf(tb);
  if (na !== nb && (strictNumbers || (na !== '' && nb !== ''))) return 0;
  const ca = ta.join('');
  const cb = tb.join('');
  if (ca === cb) return 1;
  // Bigrams forgive typos, but need some length, and must not bridge a number
  // present on one side only ("Frozen" vs "Frozen II"): then words decide.
  const charScore = na === nb && Math.min(ca.length, cb.length) >= 6 ? dice(bigrams(ca), bigrams(cb)) : 0;
  return Math.max(dice(ta, tb), charScore);
}

/** `strictNumbers`: titles must carry exactly the same numbers. */
export function isSimilarTitle(a: string, b: string, strictNumbers = false): boolean {
  return titleSimilarity(a, b, strictNumbers) >= TITLE_SIMILARITY_THRESHOLD;
}
