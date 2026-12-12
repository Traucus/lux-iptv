/**
 * In-app trailer (fichas v2): the renderer shows the YouTube embed
 * (`https://www.youtube-nocookie.com/embed/<key>`) in an iframe. The app page
 * is loaded from `file://`, so Chromium sends no Referer with the embed
 * request and YouTube answers with error 153 ("video player configuration
 * error"). main adds a fixed Referer to those requests only, and only when
 * none is present. Pure helpers here; the wiring is in `src/main/index.ts`.
 */

/** Requests that get the Referer: the embed page itself (its sub-requests already carry one). */
export const YOUTUBE_EMBED_URL_PATTERNS = [
  'https://www.youtube-nocookie.com/*',
  'https://*.youtube-nocookie.com/*',
] as const;

/** Stands in for the app's (file://) origin in the embed request. Never fetched. */
export const APP_REFERER = 'https://lux-iptv.app/';

/** The request headers with `Referer` set to APP_REFERER when no Referer is present (any casing). */
export function withEmbedReferer(headers: Readonly<Record<string, string>>): Record<string, string> {
  const hasReferer = Object.entries(headers).some(
    ([name, value]) => name.toLowerCase() === 'referer' && value.trim() !== '',
  );
  if (hasReferer) return { ...headers };
  const rest = Object.fromEntries(Object.entries(headers).filter(([name]) => name.toLowerCase() !== 'referer'));
  return { ...rest, Referer: APP_REFERER };
}

/**
 * True when the main window may navigate from `currentUrl` to `targetUrl`:
 * the same `file://` page (production) or the same origin (dev server).
 * Anything else (a link or an embed trying to take over the window) is blocked.
 */
export function isAppNavigation(currentUrl: string, targetUrl: string): boolean {
  let current: URL;
  let target: URL;
  try {
    current = new URL(currentUrl);
    target = new URL(targetUrl);
  } catch {
    return false;
  }
  if (current.protocol === 'file:') return target.protocol === 'file:' && target.pathname === current.pathname;
  return (current.protocol === 'http:' || current.protocol === 'https:') && target.origin === current.origin;
}
