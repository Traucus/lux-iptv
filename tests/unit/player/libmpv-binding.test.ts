import { describe, it, expect, vi } from 'vitest';
import { createForwardingBinding, type NativeSession } from '../../../src/main/player/libmpv-binding';

function session(): NativeSession {
  return {
    play: vi.fn(),
    stop: vi.fn(),
    setOptions: vi.fn(),
    getTrackList: vi.fn(() => [{ id: 2, type: 'audio', title: 'Spanish' }]),
    setProperty: vi.fn(),
    getProperty: vi.fn(() => 42),
    command: vi.fn(),
  };
}

describe('createForwardingBinding', () => {
  it('forwards track-list, properties, and commands to the native session', () => {
    const native = session();
    const binding = createForwardingBinding(() => native);
    expect(binding.getTrackList?.()).toEqual([{ id: 2, type: 'audio', title: 'Spanish' }]);
    binding.setProperty?.('aid', 2);
    expect(native.setProperty).toHaveBeenCalledWith('aid', 2);
    expect(binding.getProperty?.('time-pos')).toBe(42);
    binding.command?.(['sub-add', 'movie.srt']);
    expect(native.command).toHaveBeenCalledWith(['sub-add', 'movie.srt']);
  });

  it('forwards the surface rectangle to the native session', () => {
    const native = session();
    native.setSurface = vi.fn();
    const binding = createForwardingBinding(() => native);
    const rect = { x: 0, y: 88, width: 800, height: 400, visible: true };
    binding.setSurface?.(rect);
    expect(native.setSurface).toHaveBeenCalledWith(rect);
  });

  it('returns what mpv answers to a property or command', () => {
    const native = session();
    (native.setProperty as ReturnType<typeof vi.fn>).mockReturnValue(false);
    (native.command as ReturnType<typeof vi.fn>).mockReturnValue(true);
    const binding = createForwardingBinding(() => native);
    expect(binding.setProperty?.('aid', 9)).toBe(false);
    expect(binding.command?.(['sub-add', 'a.srt'])).toBe(true);
  });

  it('returns empty tracks when no session is loaded', () => {
    const binding = createForwardingBinding(() => null);
    expect(binding.getTrackList?.()).toEqual([]);
    expect(binding.getProperty?.('duration')).toBeUndefined();
  });

  it('returns native play false so open-failed is not swallowed', () => {
    const native = session();
    (native.play as ReturnType<typeof vi.fn>).mockReturnValue(false);
    const binding = createForwardingBinding(() => native);
    expect(binding.play('https://origin.example/movie.mkv', {})).toBe(false);
  });

  it('returns a play promise so the engine can await open', async () => {
    const native = session();
    (native.play as ReturnType<typeof vi.fn>).mockReturnValue(Promise.resolve(false));
    const binding = createForwardingBinding(() => native);
    await expect(Promise.resolve(binding.play('https://origin.example/movie.mkv', {}))).resolves.toBe(
      false,
    );
  });
});
