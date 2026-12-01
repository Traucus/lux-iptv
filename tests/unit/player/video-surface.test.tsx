// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, act } from '@testing-library/react';
import '@testing-library/jest-dom';

void React;

import { createPlayerApiMock, stubSurfaceLayout } from './player-api-mock';

const mock = vi.hoisted(() => ({ api: null as null | Record<string, unknown> }));
vi.mock('../../../src/renderer/lib/api', () => ({
  createLuxAPI: () => ({ player: mock.api }),
}));

import { VideoPlayer } from '../../../src/renderer/components/organisms/VideoPlayer';

const movie = { url: '', mediaFormat: 'unknown' as const, type: 'movie' as const };
let api: ReturnType<typeof createPlayerApiMock>;
let restoreLayout: () => void;

const lastSurface = () => api.setSurface.mock.calls.at(-1)?.[0];
const hidden = { x: 0, y: 0, width: 0, height: 0, visible: false };
const settle = () => act(async () => { await vi.advanceTimersByTimeAsync(0); });

beforeEach(() => {
  vi.useFakeTimers();
  api = createPlayerApiMock();
  mock.api = api;
  restoreLayout = stubSurfaceLayout({ width: 1280, height: 800, scale: 1.5 });
});

afterEach(() => {
  restoreLayout();
  vi.useRealTimers();
});

describe('video surface', () => {
  it('sits between the OSD bands in physical pixels', async () => {
    render(<VideoPlayer source={movie} />);
    await settle();
    expect(lastSurface()).toEqual({ x: 0, y: 132, width: 1920, height: 816, visible: true });
  });

  it('fills the player when the OSD hides and returns when it shows', async () => {
    render(<VideoPlayer source={movie} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(4100); });
    expect(screen.queryByTestId('osd-controls')).not.toBeInTheDocument();
    expect(lastSurface()).toEqual({ x: 0, y: 0, width: 1920, height: 1200, visible: true });
    fireEvent.mouseMove(document);
    await settle();
    expect(lastSurface()).toMatchObject({ y: 132, height: 816 });
  });

  it('does not resend an unchanged rectangle on every status poll', async () => {
    render(<VideoPlayer source={movie} />);
    await settle();
    const sent = api.setSurface.mock.calls.length;
    await act(async () => { await vi.advanceTimersByTimeAsync(3000); });
    expect(api.setSurface.mock.calls.length).toBe(sent);
  });

  it.each(['osd-audio-button', 'osd-subtitle-button', 'aspect-ratio-button'])(
    'hides while the list of %s is open',
    async (button) => {
      render(<VideoPlayer source={movie} />);
      await settle();
      fireEvent.click(screen.getByTestId(button));
      await settle();
      expect(lastSurface()).toEqual(hidden);
      fireEvent.click(screen.getAllByRole('option').at(0) ?? screen.getByTestId(button));
      await settle();
      expect(lastSurface()).toMatchObject({ visible: true });
    },
  );

  it('is hidden while something outside the player must be seen', async () => {
    const view = render(<VideoPlayer source={movie} obscured />);
    await settle();
    expect(lastSurface()).toEqual(hidden);
    view.rerender(<VideoPlayer source={movie} obscured={false} />);
    await settle();
    expect(lastSurface()).toMatchObject({ visible: true });
  });

  it('is hidden under the libmpv diagnosis', async () => {
    render(<VideoPlayer source={movie} diagnosis={{ kind: 'libmpv-open-failed' }} />);
    await settle();
    expect(lastSurface()).toEqual(hidden);
  });

  it('is reported hidden when the player unmounts', async () => {
    const view = render(<VideoPlayer source={movie} />);
    await settle();
    view.unmount();
    expect(lastSurface()).toEqual(hidden);
  });

  it('follows a window resize', async () => {
    render(<VideoPlayer source={movie} />);
    await settle();
    restoreLayout();
    restoreLayout = stubSurfaceLayout({ width: 1000, height: 700, scale: 1 });
    fireEvent(window, new Event('resize'));
    await settle();
    expect(lastSurface()).toEqual({ x: 0, y: 88, width: 1000, height: 444, visible: true });
  });
});

describe('lists', () => {
  it('open over the whole player, not inside the bottom bar', async () => {
    render(<VideoPlayer source={movie} />);
    await settle();
    fireEvent.click(screen.getByTestId('osd-audio-button'));
    const list = screen.getByTestId('track-selector-modal');
    expect(screen.getByTestId('osd-chrome-bottom')).not.toContainElement(list);
    expect(screen.getByTestId('video-player')).toContainElement(list);
  });

  it('keep the OSD while open, beyond the idle timeout', async () => {
    render(<VideoPlayer source={movie} />);
    await settle();
    fireEvent.click(screen.getByTestId('osd-subtitle-button'));
    await act(async () => { await vi.advanceTimersByTimeAsync(20000); });
    expect(screen.getByTestId('track-selector-modal')).toBeInTheDocument();
  });

  it('close with Escape without leaving fullscreen', async () => {
    render(<VideoPlayer source={movie} />);
    await settle();
    fireEvent.click(screen.getByTestId('osd-audio-button'));
    await settle();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    await settle();
    expect(screen.queryByTestId('track-selector-modal')).not.toBeInTheDocument();
    expect(api.setFullScreen).not.toHaveBeenCalled();
  });

  it('close when the backdrop is clicked', async () => {
    render(<VideoPlayer source={movie} />);
    await settle();
    fireEvent.click(screen.getByTestId('osd-audio-button'));
    fireEvent.mouseDown(screen.getByTestId('track-selector-modal'));
    expect(screen.queryByTestId('track-selector-modal')).not.toBeInTheDocument();
  });
});
