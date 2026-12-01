import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { playbackLogCheck } from '../../src/main/smoke/playback-log-check';

type Behaviour = 'rejects' | 'silent' | 'no-status' | 'opens';

/** A session that asks the local server for the stream, as mpv would. */
function fakeAddon(behaviour: Behaviour) {
  const lines: string[] = [];
  const session = {
    setOptions: () => undefined,
    play: async (url: string) => {
      const response = await fetch(url);
      if (behaviour !== 'silent') {
        lines.push(`ffmpeg v: Opening ${url}`);
        const status = behaviour === 'no-status' ? 'failed' : `HTTP error ${response.status}`;
        lines.push(`curl error: ${status}`);
      }
      return behaviour === 'opens';
    },
    stop: () => undefined,
    drainLog: () => lines.splice(0),
  };
  return { create: () => session, selfTest: () => ({ ok: true }) };
}

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'lux-smoke-log-'));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const check = (behaviour: Behaviour) =>
  playbackLogCheck({ dir, libmpvDir: '/pkg/libmpv', load: () => fakeAddon(behaviour), waitMs: 200 });

describe('playback-log smoke check', () => {
  it('passes when the log file keeps the rejection and hides the account', async () => {
    expect(check('rejects').name).toBe('playback-log');
    const result = (await check('rejects').run()) as Record<string, unknown>;
    expect(result).toMatchObject({ messages: 2, mpvQuotedTheAccount: true });
    expect(result.evidence).toBe('curl error: HTTP error 403');
    const file = readFileSync(join(dir, 'smoke-playback.log'), 'utf8');
    expect(file).toContain('=== play type=live id=1 scheme=http file=.ts');
    expect(file).toContain('ffmpeg error: Opening _');
    expect(file).not.toMatch(/smoke-user|73019264|smoke-other-panel|58274013|127\.0\.0\.1/);
  });

  it.each([
    ['silent', /no messages/],
    ['no-status', /403/],
    ['opens', /should not open/],
  ] as const)('fails when mpv is %s', async (behaviour, message) => {
    await expect(check(behaviour).run()).rejects.toThrow(message);
  });
});
