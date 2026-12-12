import { describe, it, expect } from 'vitest';
import {
  APP_REFERER,
  isAppNavigation,
  withEmbedReferer,
  YOUTUBE_EMBED_URL_PATTERNS,
} from '../../../../src/main/services/tmdb/trailer-embed';

describe('trailer embed Referer', () => {
  it('only the youtube-nocookie embed is filtered', () => {
    expect([...YOUTUBE_EMBED_URL_PATTERNS]).toEqual([
      'https://www.youtube-nocookie.com/*',
      'https://*.youtube-nocookie.com/*',
    ]);
  });

  it('adds the app Referer when none is present', () => {
    expect(withEmbedReferer({ Accept: 'text/html' })).toEqual({ Accept: 'text/html', Referer: APP_REFERER });
    expect(withEmbedReferer({ referer: '' })).toEqual({ Referer: APP_REFERER });
    expect(APP_REFERER).toBe('https://lux-iptv.app/');
  });

  it('keeps an existing Referer, in any casing, and does not mutate the input', () => {
    const headers = { referer: 'https://www.youtube-nocookie.com/embed/abc' };
    const out = withEmbedReferer(headers);
    expect(out).toEqual(headers);
    expect(out).not.toBe(headers);
    expect(withEmbedReferer({ Referer: 'https://x/' })).toEqual({ Referer: 'https://x/' });
  });
});

describe('main window navigation lock', () => {
  const page = 'file:///opt/lux/resources/app.asar/dist/renderer/index.html';

  it('allows the same app page (production) or the same origin (dev server)', () => {
    expect(isAppNavigation(page, `${page}#/content/series/3`)).toBe(true);
    expect(isAppNavigation('http://localhost:5173/', 'http://localhost:5173/persona/5')).toBe(true);
  });

  it('blocks leaving the app, including YouTube and other local files', () => {
    expect(isAppNavigation(page, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe(false);
    expect(isAppNavigation(page, 'file:///etc/passwd')).toBe(false);
    expect(isAppNavigation('http://localhost:5173/', 'https://www.youtube-nocookie.com/embed/x')).toBe(false);
    expect(isAppNavigation('http://localhost:5173/', 'http://localhost:5174/')).toBe(false);
    expect(isAppNavigation('', page)).toBe(false);
    expect(isAppNavigation('about:blank', 'about:blank')).toBe(false);
  });
});
