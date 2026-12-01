import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { createForwardingBinding, type NativeSession } from '../player/libmpv-binding.js';
import { createLibmpvEngine } from '../player/libmpv-engine.js';
import { createPlaybackRecorder } from '../player/playback-log.js';
import { loadAddon, type NativeDeps } from './checks.js';
import type { SmokeCheck } from './run.js';

/**
 * Proves with the packaged libmpv that the playback log file keeps the reason a
 * stream was rejected and none of the account. The server is local and answers
 * 403; the credentials and the content name are made up.
 */
type Deps = NativeDeps & {
  /** Smoke data folder: the log is written inside it. */
  dir: string;
  waitMs?: number;
};

const USER = 'smoke-user';
// Only digits: the word list alone would let it through.
const PASSWORD = '73019264';
// A host without a dot, of a server that was never played.
const OTHER_HOST = 'smoke-other-panel';
// In a tag line made of listed words: only dropping the line hides it.
const TAG_NUMBER = '58274013';
const SECRETS = [USER, PASSWORD, OTHER_HOST, TAG_NUMBER, '127.0.0.1'];
/** mpv reports the status in a message of its own; made-up lines never carry it. */
const EVIDENCE = /^\S+ (?!play )\S+ (error|warn|fatal): .*\b403\b/;

async function withRejectingServer<T>(use: (url: string) => Promise<T>): Promise<T> {
  const server = createServer((_request, response) => {
    response.writeHead(403, { connection: 'close' });
    response.end();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const { port } = server.address() as AddressInfo;
    return await use(`http://127.0.0.1:${port}/live/${USER}/${PASSWORD}/1.ts`);
  } finally {
    server.closeAllConnections();
    server.close();
  }
}

export function playbackLogCheck({ dir, waitMs = 5000, ...native }: Deps): SmokeCheck {
  return {
    name: 'playback-log',
    run: async () => {
      const session = loadAddon(native).create() as NativeSession | null;
      if (!session) throw new Error('the addon could not create a playback session');
      const engine = createLibmpvEngine({
        ...createForwardingBinding(() => session),
        loadLibrary: () => true,
      });
      const filePath = join(dir, 'smoke-playback.log');
      const read = () => {
        try {
          return readFileSync(filePath, 'utf8').split('\n').filter(Boolean);
        } catch {
          return [];
        }
      };

      return withRejectingServer(async (url) => {
        let fromMpv = 0;
        let carriedAccount = false;
        // Made-up lines in mpv's shape, one for each protection, so that all are
        // exercised whatever this libmpv chooses to print.
        const planted = [
          `ffmpeg error: Opening ${url} as ${USER} failed`,
          `ffmpeg error: code ${PASSWORD}`,
          `curl warn: Could not resolve host: ${OTHER_HOST}`,
          `demux info: Track: error ${TAG_NUMBER}`,
        ];
        const recorder = createPlaybackRecorder({
          filePath,
          intervalMs: 20,
          source: {
            readLog: () => {
              const lines = engine.readLog();
              fromMpv += lines.length;
              carriedAccount ||= lines.some((line) => line.includes(PASSWORD));
              return [...lines, ...planted.splice(0)];
            },
            sample: () => engine.sample(),
          },
        });
        try {
          const playback = recorder.begin({ type: 'live', id: 1, url, headers: {} });
          session.setOptions?.({ ao: 'null', vo: 'null' });
          const opened = await engine.play({ url, httpHeaders: {} });
          playback.opened(opened.ok);
          if (opened.ok) throw new Error('a rejected stream should not open');
          // The messages arrive on mpv's event thread.
          const limit = Date.now() + waitMs;
          while (!read().some((line) => EVIDENCE.test(line)) && Date.now() < limit) {
            await new Promise((resolve) => setTimeout(resolve, 20));
          }
        } finally {
          session.stop();
          recorder.end();
        }

        const written = read();
        if (fromMpv === 0) throw new Error('mpv handed over no messages');
        const leaked = SECRETS.filter((secret) => written.some((line) => line.includes(secret)));
        if (leaked.length > 0) throw new Error(`the log file still has account data (${leaked.length})`);
        const evidence = written.filter((line) => EVIDENCE.test(line)).slice(0, 3);
        if (evidence.length === 0) {
          throw new Error(`no line reports the 403 status. Last lines: ${written.slice(-8).join(' | ')}`);
        }
        return {
          messages: fromMpv,
          mpvQuotedTheAccount: carriedAccount,
          evidence: evidence.map((line) => line.slice(line.indexOf(' ') + 1)).join(' | '),
        };
      });
    },
  };
}
