import { describe, it, expect } from 'vitest';
import { liveFormatCheck } from '../../src/main/smoke/live-format-check';

type Behaviour = 'falls-back' | 'opens-ts' | 'opens-nothing' | 'slow';

/** A session that opens or fails by the address, as the local panel makes mpv do. */
function fakeAddon(behaviour: Behaviour) {
  const session = {
    setOptions: () => undefined,
    play: async (url: string) => {
      if (url.endsWith('.ts')) return behaviour === 'opens-ts';
      if (behaviour === 'slow') await new Promise((resolve) => setTimeout(resolve, 30));
      return behaviour !== 'opens-nothing';
    },
    stop: () => undefined,
  };
  return { create: () => session, selfTest: () => ({ ok: true }) };
}

const check = (behaviour: Behaviour, maxMs?: number) =>
  liveFormatCheck({
    libmpvDir: '/pkg/libmpv',
    load: () => fakeAddon(behaviour),
    ...(maxMs ? { maxMs } : {}),
  });

describe('live-format smoke check', () => {
  it('passes when the HLS fallback opens', async () => {
    expect(check('falls-back').name).toBe('live-format');
    await expect(check('falls-back').run()).resolves.toMatchObject({ format: 'hls' });
  });

  it.each([
    ['opens-ts', /expected the fallback/, undefined],
    ['opens-nothing', /neither format/, undefined],
    ['slow', /took/, 5],
  ] as const)('fails when it %s', async (behaviour, message, maxMs) => {
    await expect(check(behaviour, maxMs).run()).rejects.toThrow(message);
  });
});
