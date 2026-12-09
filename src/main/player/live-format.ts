import type { StreamFormat, StreamFormatChoice, TrackLanguages } from '../../shared/player-chrome.js';
import type { LibmpvEngine, LibmpvPlayRequest, LibmpvPlayResult } from './libmpv-engine.js';
import type { PlaybackRecorder } from './playback-log.js';

/**
 * Live channels of an Xtream panel can be asked as MPEG-TS (one continuous
 * connection) or as HLS (a playlist asked again and again). This opens one and
 * falls back to the other. The stored address does not change.
 */

/** `/live/<user>/<password>/<id>.<ts|m3u8>`, the panel's shape. */
const PANEL_LIVE = /^(https?:\/\/[^?#]+\/live\/[^/?#]+\/[^/?#]+\/\d+)\.(?:ts|m3u8)([?#].*)?$/i;

/** How long MPEG-TS may take to open before HLS gets its turn. */
export const TS_OPEN_TIMEOUT_SEC = 10;

export type LiveCandidate = { url: string; format: StreamFormat | null };

export function liveCandidates(
  url: string,
  choice: StreamFormatChoice = 'auto',
  worked?: StreamFormat,
): LiveCandidate[] {
  const match = PANEL_LIVE.exec(url);
  if (!match) return [{ url, format: null }];
  const [, base, rest = ''] = match;
  const ts: LiveCandidate = { url: `${base}.ts${rest}`, format: 'ts' };
  const hls: LiveCandidate = { url: `${base}.m3u8${rest}`, format: 'hls' };
  const first = choice === 'auto' ? worked : choice;
  return first === 'hls' ? [hls, ts] : [ts, hls];
}

export type OpenRequest = {
  type: 'live' | 'movie' | 'episode';
  id: number;
  url: string;
  httpHeaders: Record<string, string>;
  languages: TrackLanguages;
  nativeWindowHandle?: Buffer;
  choice?: StreamFormatChoice;
  worked?: StreamFormat;
};

export type Opened = { result: LibmpvPlayResult; format: StreamFormat | null };

export function createLiveOpener(
  engine: Pick<LibmpvEngine, 'play'>,
  recorder: Pick<PlaybackRecorder, 'begin'> | null,
) {
  // A newer play or a stop makes a pending fallback pointless, and harmful.
  let generation = 0;

  return {
    cancel(): void {
      generation += 1;
    },
    async open(request: OpenRequest): Promise<Opened> {
      const mine = ++generation;
      const live = request.type === 'live';
      const candidates: LiveCandidate[] = live
        ? liveCandidates(request.url, request.choice, request.worked)
        : [{ url: request.url, format: null }];

      let last: Opened | null = null;
      for (const { url, format } of candidates) {
        if (mine !== generation) break;
        const recorded = recorder?.begin({
          type: request.type,
          id: request.id,
          url,
          headers: request.httpHeaders,
        });
        const play: LibmpvPlayRequest = {
          url,
          httpHeaders: request.httpHeaders,
          profile: live ? 'live' : 'vod',
          languages: request.languages,
          ...(format === 'ts' ? { openTimeoutSec: TS_OPEN_TIMEOUT_SEC } : {}),
          ...(request.nativeWindowHandle ? { nativeWindowHandle: request.nativeWindowHandle } : {}),
        };
        const result = await engine.play(play);
        recorded?.opened(result.ok, result.ok ? undefined : result.error.details.kind);
        // Replaced meanwhile: the addon may be answering for the newer address.
        if (result.ok) return { result, format: mine === generation ? format : null };
        last = { result, format: null };
        // Without libmpv no address will open.
        if (result.error.details.kind === 'libmpv-load-failed') break;
      }
      // `open` always makes the first attempt: nothing can cancel before it.
      return last as Opened;
    },
  };
}
