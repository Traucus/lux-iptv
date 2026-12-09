import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createForwardingBinding, type NativeSession } from '../player/libmpv-binding.js';
import { createLibmpvEngine } from '../player/libmpv-engine.js';
import { createLiveOpener } from '../player/live-format.js';
import { loadAddon, type NativeDeps } from './checks.js';
import { silentWav } from './silent-wav.js';
import type { SmokeCheck } from './run.js';

/**
 * Proves with the packaged libmpv that a panel without MPEG-TS still plays: the
 * local server never answers `.ts` and serves media at `.m3u8` (mpv reads the
 * content, not the name). It also proves that the addon gives up on the first
 * attempt: mpv's own network timeout does not end a silent server.
 */
type Deps = NativeDeps & {
  /** The first attempt must give up well before the usual 32 s. */
  maxMs?: number;
};

async function withPanel<T>(use: (url: string) => Promise<T>): Promise<T> {
  const media = silentWav();
  const server = createServer((request, response) => {
    // Silence, not a rejection: only the wait of the addon can end it.
    if (request.url?.endsWith('.ts')) return;
    response.writeHead(200, { 'content-length': media.length, connection: 'close' });
    response.end(media);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const { port } = server.address() as AddressInfo;
    return await use(`http://127.0.0.1:${port}/live/smoke/smoke/1.m3u8`);
  } finally {
    server.closeAllConnections();
    server.close();
  }
}

export function liveFormatCheck({ maxMs = 20_000, ...native }: Deps): SmokeCheck {
  return {
    name: 'live-format',
    run: async () => {
      const session = loadAddon(native).create() as NativeSession | null;
      if (!session) throw new Error('the addon could not create a playback session');
      const engine = createLibmpvEngine({
        ...createForwardingBinding(() => session),
        loadLibrary: () => true,
      });
      const opener = createLiveOpener(engine, null);
      return withPanel(async (url) => {
        try {
          session.setOptions?.({ ao: 'null', vo: 'null', pause: 'yes' });
          const started = Date.now();
          const { result, format } = await opener.open({
            type: 'live',
            id: 1,
            url,
            httpHeaders: {},
            languages: {},
          });
          const elapsedMs = Date.now() - started;
          if (!result.ok) throw new Error('neither format opened');
          if (format !== 'hls') throw new Error(`expected the fallback, opened ${String(format)}`);
          if (elapsedMs > maxMs) throw new Error(`the fallback took ${elapsedMs} ms`);
          return { format, elapsedMs };
        } finally {
          session.stop();
        }
      });
    },
  };
}
