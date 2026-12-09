import { describe, it, expect, vi } from 'vitest';
import { createLiveOpener, liveCandidates } from '../../../src/main/player/live-format';
import type { LibmpvPlayRequest, LibmpvPlayResult } from '../../../src/main/player/libmpv-engine';

const BASE = 'http://panel.example:8080/live/user/pass/2572';
const OK: LibmpvPlayResult = { ok: true, engine: 'libmpv' };
const failed = (kind: 'libmpv-open-failed' | 'libmpv-load-failed'): LibmpvPlayResult => ({
  ok: false,
  error: { code: 'INTERNAL', details: { kind } },
});

const formats = (...args: Parameters<typeof liveCandidates>) =>
  liveCandidates(...args).map((candidate) => candidate.format);

describe('liveCandidates', () => {
  it('tries MPEG-TS first and keeps HLS as the fallback', () => {
    expect(liveCandidates(`${BASE}.m3u8`)).toEqual([
      { url: `${BASE}.ts`, format: 'ts' },
      { url: `${BASE}.m3u8`, format: 'hls' },
    ]);
  });

  it('starts with what worked last, or with the choice of the person', () => {
    expect(formats(`${BASE}.m3u8`, 'auto', 'hls')).toEqual(['hls', 'ts']);
    expect(formats(`${BASE}.m3u8`, 'auto', 'ts')).toEqual(['ts', 'hls']);
    expect(formats(`${BASE}.ts`, 'hls', 'ts')).toEqual(['hls', 'ts']);
    expect(formats(`${BASE}.ts`, 'ts', 'hls')).toEqual(['ts', 'hls']);
  });

  it('keeps the query of the address', () => {
    expect(liveCandidates(`${BASE}.m3u8?token=a`)[0]?.url).toBe(`${BASE}.ts?token=a`);
  });

  it.each([
    'https://origin.example/live.m3u8',
    'http://panel.example/movie/user/pass/9.m3u8',
    'http://panel.example/live/user/pass/9.mpd',
  ])('opens %s as stored', (url) => {
    expect(liveCandidates(url)).toEqual([{ url, format: null }]);
  });
});

function setup(results: LibmpvPlayResult[]) {
  const play = vi.fn<[LibmpvPlayRequest], Promise<LibmpvPlayResult>>();
  for (const result of results) play.mockResolvedValueOnce(result);
  const opened = vi.fn();
  const begin = vi.fn(() => ({ opened }));
  const opener = createLiveOpener({ play }, { begin });
  const open = (url = `${BASE}.m3u8`) =>
    opener.open({ type: 'live', id: 9, url, httpHeaders: {}, languages: {} });
  return { play, begin, opened, opener, open };
}

describe('createLiveOpener', () => {
  it('falls back to HLS when MPEG-TS does not open, and records both attempts', async () => {
    const { play, begin, opened, open } = setup([failed('libmpv-open-failed'), OK]);
    await expect(open()).resolves.toEqual({ result: OK, format: 'hls' });
    expect(play.mock.calls.map(([request]) => request.url)).toEqual([`${BASE}.ts`, `${BASE}.m3u8`]);
    expect(play.mock.calls[0]?.[0].openTimeoutSec).toBe(10);
    expect(play.mock.calls[1]?.[0]).not.toHaveProperty('openTimeoutSec');
    expect(begin).toHaveBeenCalledTimes(2);
    expect(opened.mock.calls).toEqual([[false, 'libmpv-open-failed'], [true, undefined]]);
  });

  it('does not try another format when libmpv cannot be loaded', async () => {
    const { play, open } = setup([failed('libmpv-load-failed')]);
    await expect(open()).resolves.toMatchObject({ format: null });
    expect(play).toHaveBeenCalledTimes(1);
  });

  it('drops the fallback when the person left or chose something else', async () => {
    const { play, opener, open } = setup([]);
    let finish: (result: LibmpvPlayResult) => void = () => undefined;
    play.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
    const pending = open();
    opener.cancel();
    finish(failed('libmpv-open-failed'));
    await expect(pending).resolves.toMatchObject({ format: null });
    expect(play).toHaveBeenCalledTimes(1);
  });

  it('reports no format for an attempt that a newer play replaced', async () => {
    const { play, open } = setup([]);
    let finish: (result: LibmpvPlayResult) => void = () => undefined;
    play.mockReturnValueOnce(new Promise((resolve) => (finish = resolve))).mockResolvedValue(OK);
    const first = open();
    await expect(open()).resolves.toMatchObject({ format: 'ts' });
    finish(OK);
    await expect(first).resolves.toEqual({ result: OK, format: null });
  });

  it('plays movies as stored', async () => {
    const { play, opener } = setup([OK]);
    const url = 'http://panel.example/movie/user/pass/9.mkv';
    await expect(
      opener.open({ type: 'movie', id: 9, url, httpHeaders: {}, languages: {} }),
    ).resolves.toEqual({ result: OK, format: null });
    expect(play.mock.calls[0]?.[0]).toMatchObject({ url, profile: 'vod' });
  });
});
