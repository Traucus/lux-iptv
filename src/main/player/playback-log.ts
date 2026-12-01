import { appendFileSync, mkdirSync, renameSync, statSync } from 'node:fs';
import { dirname } from 'node:path';
import { createRedactor, describeAddress } from './playback-redaction.js';

/**
 * Writes what libmpv says while something plays, with everything but diagnostic
 * words and numbers hidden, so a failing stream can be diagnosed. Messages are
 * appended each tick, before the status is asked for: they survive a freeze.
 * Nothing here may break playback.
 */
export type PlaybackLogSource = {
  readLog(): string[];
  sample(): Record<string, string>;
};

export type PlaybackRequest = {
  type: string;
  id: number;
  url: string;
  headers: Record<string, string>;
};

/** One playback. Calls that arrive after another one started are ignored. */
export type RecordedPlayback = {
  /** The open attempt finished: record it and start asking for the status. */
  opened(ok: boolean, kind?: string): void;
};

export type PlaybackRecorder = {
  begin(request: PlaybackRequest): RecordedPlayback;
  end(): void;
};

type Options = {
  filePath: string;
  source: PlaybackLogSource;
  intervalMs?: number;
  maxBytes?: number;
};

const DEFAULT_MAX_BYTES = 2_000_000;
/** mpv property values are identifiers and numbers. */
const STATUS_VALUE = /^[a-z0-9_.,+-]{1,40}$/i;
const HEADER_NAME = /^[a-z-]{1,30}$/i;

type Active = { redact: (line: string) => string; sampling: boolean };

export function createPlaybackRecorder(options: Options): PlaybackRecorder {
  const { filePath, source, intervalMs = 1000, maxBytes = DEFAULT_MAX_BYTES } = options;
  const previous = filePath.replace(/(\.log)?$/, '.old.log');
  let active: Active | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;

  const write = (lines: string[]) => {
    if (lines.length === 0) return;
    const stamp = new Date().toISOString();
    try {
      mkdirSync(dirname(filePath), { recursive: true });
      try {
        if (statSync(filePath).size > maxBytes) renameSync(filePath, previous);
      } catch {
        // The file does not exist yet.
      }
      appendFileSync(filePath, lines.map((line) => `${stamp} ${line}\n`).join(''));
    } catch {
      // A log that cannot be written must not stop the video.
    }
  };

  const writeMessages = (playback: Active) => {
    try {
      write(source.readLog().map(playback.redact).filter(Boolean));
    } catch {
      // Diagnostics only.
    }
  };

  const writeStatus = () => {
    try {
      const status = Object.entries(source.sample()).map(
        ([name, value]) => `${name}=${STATUS_VALUE.test(value) ? value : '_'}`,
      );
      if (status.length > 0) write([`sample ${status.join(' ')}`]);
    } catch {
      // Diagnostics only.
    }
  };

  const tick = () => {
    if (!active) return;
    writeMessages(active);
    if (active.sampling) writeStatus();
  };

  const end = () => {
    if (!active) return;
    // No status here: after a stop there is nothing left to ask.
    writeMessages(active);
    if (timer) clearInterval(timer);
    timer = null;
    write(['=== end']);
    active = null;
  };

  return {
    begin(request) {
      end();
      const playback: Active = { redact: createRedactor(request.url, request.headers), sampling: false };
      active = playback;
      const headerNames = Object.keys(request.headers).filter((name) => HEADER_NAME.test(name));
      write([
        `=== play type=${request.type} id=${request.id} ${describeAddress(request.url)} ` +
          `headers=${headerNames.join(',') || 'none'}`,
      ]);
      timer = setInterval(tick, intervalMs);
      return {
        opened(ok, kind) {
          if (active !== playback) return;
          writeMessages(playback);
          write([`open ok=${ok}${kind ? ` kind=${kind}` : ''}`]);
          // While mpv is still opening, a status query could block the app.
          playback.sampling = ok;
        },
      };
    },
    end,
  };
}
