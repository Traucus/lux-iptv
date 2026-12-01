import { describe, it, expect, afterEach, beforeEach } from 'vitest';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { playerControlsCheck } from '../../src/main/smoke/player-controls';
import type { LibmpvTrackListEntry } from '../../src/shared/player-chrome';

type Fault =
  | 'open'
  | 'audio-add'
  | 'sub-add'
  | 'ignore-aid'
  | 'ignore-sid'
  | 'ignore-aspect'
  | 'reject-aspect'
  | 'no-end';

/** A session that behaves like mpv for the calls the check makes. */
function fakeAddon(fault?: Fault) {
  const calls: string[] = [];
  const tracks: LibmpvTrackListEntry[] = [];
  const properties = new Map<string, string>();
  let end: { reason: number; error: number } | undefined;
  const select = (type: string, id: number | null) => {
    for (const track of tracks.filter((item) => item.type === type)) track.selected = track.id === id;
  };
  const add = (type: string) => {
    const id = tracks.filter((item) => item.type === type).length + 1;
    tracks.push({ id, type, selected: false });
    return id;
  };
  const session = {
    setOptions: (options: Record<string, unknown>) => {
      calls.push(`options ${Object.keys(options).join(',')}`);
    },
    play: (url: string) => {
      calls.push(`play ${url}`);
      if (fault === 'open') return false;
      select('audio', add('audio'));
      return true;
    },
    stop: () => {
      calls.push('stop');
    },
    command: ([name]: Array<string | number>) => {
      if (name === fault) return false;
      if (name === 'audio-add') add('audio');
      if (name === 'sub-add') select('sub', add('sub'));
      // mpv reports end-file reason 0 once a seek reaches the end of a playing file.
      if (name === 'seek' && fault !== 'no-end') end = { reason: 0, error: 0 };
      return true;
    },
    getEndFile: () => end,
    getTrackList: () => tracks.map((track) => ({ ...track })),
    setProperty: (name: string, value: string | number) => {
      if (name === 'aid' && fault !== 'ignore-aid') select('audio', Number(value));
      if (name === 'sid' && fault !== 'ignore-sid') select('sub', value === 'no' ? null : Number(value));
      if (name === 'video-aspect-override' || name === 'panscan') {
        if (fault === 'reject-aspect') return false;
        if (fault !== 'ignore-aspect') {
          const ratios: Record<string, string> = { '16:9': '1.777778', '4:3': '1.333333' };
          properties.set(name, name === 'panscan' ? Number(value).toFixed(6) : (ratios[String(value)] ?? 'no'));
        }
      }
      return true;
    },
    getProperty: (name: string) => (name === 'time-pos' ? '0.000000' : properties.get(name)),
  };
  return { calls, addon: { create: () => session, selfTest: () => ({ ok: true }) } };
}

let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'lux-smoke-controls-'));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const run = (fault?: Fault) => {
  const fake = fakeAddon(fault);
  const check = playerControlsCheck({ dir, libmpvDir: '/pkg/libmpv', load: () => fake.addon, waitMs: 50 });
  return { fake, check, result: check.run() };
};

describe('player-controls smoke check', () => {
  it('drives the engine through tracks, subtitles and every aspect option', async () => {
    const { check, result, fake } = run();
    expect(check.name).toBe('player-controls');
    await expect(result).resolves.toEqual({
      audioTracks: 2,
      subtitleTracks: 1,
      aspectModes: 4,
      endReported: true,
    });
    expect(fake.calls[0]).toBe('options ao,vo,pause');
    expect(fake.calls.at(-1)).toBe('stop');
  });

  it('writes its media in the smoke folder, with a non-ASCII subtitle name', async () => {
    await run().result;
    const wav = readFileSync(join(dir, 'tone-a.wav'));
    expect(wav.toString('ascii', 0, 4)).toBe('RIFF');
    expect(wav.readUInt32LE(4)).toBe(wav.length - 8);
    expect(wav.readUInt32LE(40)).toBe(wav.length - 44);
    expect(existsSync(join(dir, 'subtítulo ñ á.srt'))).toBe(true);
  });

  it.each([
    ['open', /open/],
    ['audio-add', /second audio track/],
    ['sub-add', /subtitle file/],
    ['ignore-aid', /audio track 2/],
    ['ignore-sid', /subtitle off|subtitle track/],
    ['ignore-aspect', /aspect/],
    ['reject-aspect', /aspect/],
    ['no-end', /end of the file/],
  ] as const)('fails and names the step when %s goes wrong', async (fault, message) => {
    const { result, fake } = run(fault);
    await expect(result).rejects.toThrow(message);
    expect(fake.calls.at(-1)).toBe('stop');
  });
});
