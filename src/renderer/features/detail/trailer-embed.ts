/**
 * The YouTube embed of the in-app trailer and the few messages of the
 * YouTube IFrame player API (postMessage, JSON) the dialog uses to learn
 * that a trailer cannot play. No YouTube script is loaded: the app sends
 * "listening" to the iframe, and the player answers with its events.
 */

/** A YouTube video id: 11 characters of letters, digits, "_" and "-". */
export const YOUTUBE_KEY = /^[A-Za-z0-9_-]{11}$/;

/** The only origin the content policy allows in `frame-src`. */
export const TRAILER_ORIGIN = 'https://www.youtube-nocookie.com';

/**
 * The page origin YouTube needs (`origin=`) to talk back, only when it is a
 * web origin. A packaged app runs from `file://` (origin "null"): left out.
 */
export function pageOrigin(origin: string | undefined = globalThis.location?.origin): string | null {
  if (!origin) return null;
  return /^https?:\/\/[^/\s]+$/.test(origin) ? origin : null;
}

/** Embed URL of a trailer, or null when the key is not a YouTube id. */
export function trailerEmbedUrl(key: string, origin: string | null = pageOrigin()): string | null {
  if (!YOUTUBE_KEY.test(key)) return null;
  const params = new URLSearchParams({ autoplay: '1', rel: '0', modestbranding: '1', enablejsapi: '1' });
  if (origin) params.set('origin', origin);
  return `${TRAILER_ORIGIN}/embed/${key}?${params.toString()}`;
}

/** Messages that ask the player to report its events (as the IFrame API does). */
export function listeningMessages(id: number): string[] {
  return [
    JSON.stringify({ event: 'listening', id, channel: 'widget' }),
    JSON.stringify({ event: 'command', func: 'addEventListener', args: ['onError'], id, channel: 'widget' }),
  ];
}

export type PlayerMessage = 'error' | 'other';

/**
 * What a window message says about the trailer player: 'error' for the
 * player's `onError` event, 'other' for any other message of the player,
 * null when it is not from the player (another origin or window, or data
 * that is not the player's JSON).
 */
export function readPlayerMessage(
  event: Pick<MessageEvent, 'origin' | 'data' | 'source'>,
  player: MessageEventSource | null,
): PlayerMessage | null {
  if (event.origin !== TRAILER_ORIGIN) return null;
  if (!player || event.source !== player) return null;
  let data: unknown = event.data;
  if (typeof data === 'string') {
    if (data.length > 100_000) return null;
    try {
      data = JSON.parse(data);
    } catch {
      return null;
    }
  }
  if (typeof data !== 'object' || data === null) return null;
  const name = (data as { event?: unknown }).event;
  if (typeof name !== 'string') return null;
  return name === 'onError' ? 'error' : 'other';
}
