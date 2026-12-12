/** Spanish names for TMDB language and country codes, and series status labels. */

const LANGUAGES: Readonly<Record<string, string>> = Object.freeze({
  en: 'Inglés',
  es: 'Español',
  fr: 'Francés',
  ja: 'Japonés',
  ko: 'Coreano',
  it: 'Italiano',
  de: 'Alemán',
  pt: 'Portugués',
  zh: 'Chino',
  hi: 'Hindi',
  ru: 'Ruso',
  sv: 'Sueco',
  da: 'Danés',
  no: 'Noruego',
  tr: 'Turco',
  pl: 'Polaco',
  nl: 'Neerlandés',
  th: 'Tailandés',
});

const SERIES_STATUS: Readonly<Record<string, string>> = Object.freeze({
  'Returning Series': 'En emisión',
  Ended: 'Finalizada',
  Canceled: 'Cancelada',
  Cancelled: 'Cancelada',
  'In Production': 'En producción',
});

type DisplayNamesType = 'language' | 'region';

function displayName(type: DisplayNamesType, code: string): string | null {
  try {
    if (typeof Intl.DisplayNames !== 'function') return null;
    const name = new Intl.DisplayNames(['es'], { type, fallback: 'none' }).of(code);
    return name && name !== code ? name : null;
  } catch {
    return null;
  }
}

function capitalize(text: string): string {
  return text.charAt(0).toLocaleUpperCase('es') + text.slice(1);
}

/** "en" → "Inglés". Unknown codes fall back to Intl, then to the code itself. */
export function languageName(code: string | null | undefined): string | null {
  const trimmed = code?.trim().toLowerCase();
  if (!trimmed || trimmed === 'xx') return null;
  const known = LANGUAGES[trimmed];
  if (known) return known;
  const intl = displayName('language', trimmed);
  return intl ? capitalize(intl) : trimmed;
}

/** "US" → "Estados Unidos". Falls back to TMDB's (English) name, then to the code. */
export function countryName(code: string | null | undefined, fallback?: string | null): string | null {
  const trimmed = code?.trim().toUpperCase();
  if (!trimmed) return fallback?.trim() ? fallback.trim() : null;
  return displayName('region', trimmed) ?? (fallback?.trim() ? fallback.trim() : trimmed);
}

/** TMDB series status in Spanish; unknown values are kept as TMDB gives them. */
export function seriesStatusLabel(status: string | null | undefined): string | null {
  const trimmed = status?.trim();
  if (!trimmed) return null;
  return SERIES_STATUS[trimmed] ?? trimmed;
}
