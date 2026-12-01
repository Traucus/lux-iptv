import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ASPECT_OPTIONS,
  libmpvAspectProperties,
  mapLibmpvTracks,
  surfaceInsets,
  toPhysicalRect,
} from '../../../src/shared/player-chrome';
import { createLibmpvEngine, type LibmpvBinding } from '../../../src/main/player/libmpv-engine';

describe('video surface geometry', () => {
  it('converts a CSS box to physical pixels at 150 %', () => {
    expect(toPhysicalRect({ left: 0, top: 88, right: 1280, bottom: 632 }, 1.5)).toEqual({
      x: 0,
      y: 132,
      width: 1920,
      height: 816,
    });
  });

  it('rounds edges so fractional scales leave no gap', () => {
    const rect = toPhysicalRect({ left: 0.4, top: 88, right: 801, bottom: 600.4 }, 1.25);
    expect(rect.y + rect.height).toBe(Math.round(600.4 * 1.25));
    expect(rect.x + rect.width).toBe(Math.round(801 * 1.25));
  });

  it('never returns a negative size', () => {
    expect(toPhysicalRect({ left: 10, top: 10, right: 5, bottom: 5 }, 1)).toMatchObject({
      width: 0,
      height: 0,
    });
  });

  it('keeps the OSD bands free while the OSD is visible and fills the player when hidden', () => {
    expect(surfaceInsets({ osdVisible: true, nextCardVisible: false })).toEqual({
      top: 88,
      right: 0,
      bottom: 168,
    });
    expect(surfaceInsets({ osdVisible: false, nextCardVisible: false })).toEqual({
      top: 0,
      right: 0,
      bottom: 0,
    });
  });

  it('leaves room for the next episode card', () => {
    expect(surfaceInsets({ osdVisible: false, nextCardVisible: true }).right).toBe(368);
  });
});

describe('aspect options', () => {
  it('offers Original, 16:9, 4:3 and Zoom in that order', () => {
    expect(ASPECT_OPTIONS.map((option) => option.label)).toEqual(['Original', '16:9', '4:3', 'Zoom']);
  });

  it.each([
    ['fit', 'no', '0.0'],
    ['16:9', '16:9', '0.0'],
    ['4:3', '4:3', '0.0'],
    ['zoom', 'no', '1.0'],
  ] as const)('maps %s to mpv properties', (mode, override, panscan) => {
    expect(libmpvAspectProperties(mode)).toEqual([
      ['video-aspect-override', override],
      ['panscan', panscan],
    ]);
  });
});

describe('engine results', () => {
  const binding = (setProperty: LibmpvBinding['setProperty']): LibmpvBinding => ({
    loadLibrary: () => true,
    play: vi.fn(),
    stop: vi.fn(),
    setProperty,
    command: vi.fn(() => false),
    setSurface: vi.fn(),
  });

  it('reports which track mpv has selected', () => {
    expect(
      mapLibmpvTracks(
        [
          { id: 1, type: 'audio', lang: 'spa' },
          { id: 2, type: 'audio', lang: 'eng', selected: true },
        ],
        'audio',
      ),
    ).toEqual([
      { id: 1, name: 'spa', lang: 'spa' },
      { id: 2, name: 'eng', lang: 'eng', selected: true },
    ]);
  });

  it('applies both aspect properties', () => {
    const setProperty = vi.fn(() => true);
    expect(createLibmpvEngine(binding(setProperty)).setAspect('zoom')).toBe(true);
    expect(setProperty.mock.calls).toEqual([
      ['video-aspect-override', 'no'],
      ['panscan', '1.0'],
    ]);
  });

  it('returns false when mpv rejects a change', () => {
    const engine = createLibmpvEngine(binding(vi.fn(() => false)));
    expect(engine.setAudioTrack(2)).toBe(false);
    expect(engine.setSubtitleTrack(-1)).toBe(false);
    expect(engine.setAspect('4:3')).toBe(false);
    expect(engine.addSubtitle('C:/subs/a.srt')).toBe(false);
  });

  it('forwards the surface rectangle', () => {
    const native = binding(vi.fn());
    const rect = { x: 0, y: 132, width: 1920, height: 816, visible: true };
    createLibmpvEngine(native).setSurface(rect);
    expect(native.setSurface).toHaveBeenCalledWith(rect);
  });
});

describe('native surface source', () => {
  const addon = readFileSync(join(__dirname, '../../../native/lux-libmpv/src/addon.cc'), 'utf8');

  it('takes its rectangle from the app instead of fixed insets', () => {
    expect(addon).toContain('InstanceMethod("setSurface"');
    expect(addon).not.toMatch(/kOsdTop|kOsdBottom|setEmbedVisible/);
  });

  it('leaves mouse and keyboard to the application', () => {
    expect(addon).toMatch(/WS_CHILD \| WS_VISIBLE \| WS_CLIPSIBLINGS \| WS_DISABLED/);
    for (const option of ['input-default-bindings', 'input-vo-keyboard', 'input-cursor']) {
      expect(addon).toContain(`"${option}", "no"`);
    }
  });
});
