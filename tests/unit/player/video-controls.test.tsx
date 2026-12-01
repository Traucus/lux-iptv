// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, screen, fireEvent, act, within } from '@testing-library/react';
import '@testing-library/jest-dom';

void React;

import { createPlayerApiMock } from './player-api-mock';

const mock = vi.hoisted(() => ({ api: null as null | Record<string, unknown> }));
vi.mock('../../../src/renderer/lib/api', () => ({
  createLuxAPI: () => ({ player: mock.api }),
}));

import { VideoPlayer } from '../../../src/renderer/components/organisms/VideoPlayer';

const movie = { url: '', mediaFormat: 'unknown' as const, type: 'movie' as const, title: 'Dune' };
let api: ReturnType<typeof createPlayerApiMock>;

const settle = () => act(async () => { await vi.advanceTimersByTimeAsync(0); });
const click = async (testId: string) => {
  fireEvent.click(screen.getByTestId(testId));
  await settle();
};
const selectedOption = () =>
  within(screen.getByRole('dialog'))
    .getAllByRole('option')
    .find((option) => option.getAttribute('aria-selected') === 'true');

async function mount(source: typeof movie | (Omit<typeof movie, 'type'> & { type: 'live' }) = movie) {
  render(<VideoPlayer source={source} />);
  await settle();
}

beforeEach(() => {
  vi.useFakeTimers();
  api = createPlayerApiMock();
  mock.api = api;
});

afterEach(() => {
  vi.useRealTimers();
});

describe('tracks', () => {
  it('marks the track mpv reports as selected, by id', async () => {
    api.state.audio = [
      { id: 1, name: 'English' },
      { id: 2, name: 'Spanish', selected: true },
    ];
    await mount();
    await click('osd-audio-button');
    expect(selectedOption()).toHaveTextContent('Spanish');
    expect(screen.getByTestId('osd-audio-badge')).toHaveTextContent('Spanish');
  });

  it('changes audio and shows the new selection', async () => {
    await mount();
    await click('osd-audio-button');
    fireEvent.click(screen.getByRole('option', { name: /spanish/i }));
    await settle();
    expect(api.setAudioTrack).toHaveBeenCalledWith({ aid: 2 });
    await click('osd-audio-button');
    expect(selectedOption()).toHaveTextContent('Spanish');
  });

  it('marks Off when no subtitle is selected', async () => {
    await mount();
    await click('osd-subtitle-button');
    expect(selectedOption()).toHaveTextContent('Off');
  });

  it('does not repeat a language that is also the name', async () => {
    api.state.audio = [
      { id: 1, name: 'spa', lang: 'spa', selected: true },
      { id: 2, name: 'Commentary', lang: 'eng' },
    ];
    await mount();
    await click('osd-audio-button');
    const [first, second] = screen.getAllByRole('option');
    expect(first?.textContent).toBe('spa');
    expect(second).toHaveTextContent('[eng] Commentary');
  });

  it.each([
    ['setAudioTrack', 'osd-audio-button', /spanish/i, 'Could not change the audio track'],
    ['setSubtitleTrack', 'osd-subtitle-button', /forced/i, 'Could not change the subtitle'],
  ] as const)('tells the person when %s is rejected', async (method, button, option, message) => {
    api[method].mockResolvedValue({ error: { code: 'INTERNAL', message: 'rejected' } } as never);
    await mount();
    await click(button);
    fireEvent.click(screen.getByRole('option', { name: option }));
    await settle();
    expect(screen.getByTestId('player-notice')).toHaveTextContent(message);
    await act(async () => { await vi.advanceTimersByTimeAsync(6000); });
    expect(screen.queryByTestId('player-notice')).not.toBeInTheDocument();
  });
});

describe('aspect', () => {
  it('starts in Original and sends the choice to mpv', async () => {
    await mount();
    await click('aspect-ratio-button');
    expect(selectedOption()).toHaveTextContent('Original');
    await click('aspect-ratio-option-zoom');
    expect(api.setAspect).toHaveBeenCalledWith({ mode: 'zoom' });
    await click('aspect-ratio-button');
    expect(selectedOption()).toHaveTextContent('Zoom');
  });

  it('keeps the previous option and says so when mpv rejects it', async () => {
    api.setAspect.mockResolvedValue({ error: { code: 'INTERNAL', message: 'rejected' } } as never);
    await mount();
    await click('aspect-ratio-button');
    await click('aspect-ratio-option-4-3');
    expect(screen.getByTestId('player-notice')).toHaveTextContent('Could not change the picture size');
    await click('aspect-ratio-button');
    expect(selectedOption()).toHaveTextContent('Original');
  });
});

describe('external subtitle', () => {
  it('asks main to open the dialog and lists the loaded file', async () => {
    await mount();
    await click('osd-load-subtitle');
    expect(api.pickSubtitle).toHaveBeenCalledTimes(1);
    await click('osd-subtitle-button');
    expect(selectedOption()).toHaveTextContent('subtítulo.srt');
  });

  it('shows nothing when the dialog is cancelled', async () => {
    api.pickSubtitle.mockResolvedValue({ data: null });
    await mount();
    await click('osd-load-subtitle');
    expect(screen.queryByTestId('player-notice')).not.toBeInTheDocument();
  });

  it('reports a file that cannot be loaded', async () => {
    api.pickSubtitle.mockResolvedValue({ error: { code: 'INTERNAL', message: 'x' } });
    await mount();
    await click('osd-load-subtitle');
    expect(screen.getByTestId('player-notice')).toHaveTextContent('Could not load the subtitle file');
  });
});

describe('OSD buttons', () => {
  it('show a text label and a tooltip', async () => {
    await mount();
    const labels: Array<[string, string]> = [
      ['osd-rewind10', '-10 s'],
      ['osd-play-pause', 'Pause'],
      ['osd-forward10', '+10 s'],
      ['osd-audio-button', 'Audio'],
      ['osd-subtitle-button', 'Subtitles'],
      ['osd-load-subtitle', 'Open .srt'],
      ['osd-fullscreen', 'Fullscreen'],
      ['aspect-ratio-button', 'Aspect'],
    ];
    for (const [testId, label] of labels) {
      expect(screen.getByTestId(testId)).toHaveTextContent(label);
      expect(screen.getByTestId(testId)).toHaveAttribute('title');
    }
  });

  it('disable both skip buttons for live and say why audio is disabled', async () => {
    api.state.audio = [{ id: 1, name: 'Only', selected: true }];
    await mount({ ...movie, type: 'live' });
    expect(screen.getByTestId('osd-rewind10')).toBeDisabled();
    expect(screen.getByTestId('osd-forward10')).toBeDisabled();
    expect(screen.getByTestId('osd-audio-button')).toBeDisabled();
    expect(screen.getByTestId('osd-audio-button')).toHaveAttribute(
      'title',
      'Audio tracks (only one available)',
    );
  });

  it('enter and leave fullscreen with the same button', async () => {
    await mount();
    await click('osd-fullscreen');
    expect(api.setFullScreen).toHaveBeenLastCalledWith({ fullscreen: true });
    expect(screen.getByTestId('osd-fullscreen')).toHaveTextContent('Exit');
    await click('osd-fullscreen');
    expect(api.setFullScreen).toHaveBeenLastCalledWith({ fullscreen: false });
  });

  it('follow a fullscreen change made outside the button', async () => {
    await mount();
    api.state.fullscreen = true;
    await act(async () => { await vi.advanceTimersByTimeAsync(1100); });
    expect(screen.getByTestId('osd-fullscreen')).toHaveTextContent('Exit');
  });

  it('keep the paused icon when the host re-renders', async () => {
    const view = render(<VideoPlayer source={movie} onEnded={() => {}} />);
    await settle();
    await click('osd-play-pause');
    view.rerender(<VideoPlayer source={movie} onEnded={() => {}} obscured />);
    await settle();
    expect(screen.getByTestId('osd-play-pause')).toHaveTextContent('Play');
  });
});

describe('top bar', () => {
  it('shows the content title', async () => {
    await mount();
    expect(screen.getByTestId('osd-title')).toHaveTextContent('Dune');
  });

  it('leaves fullscreen and calls the host on Back', async () => {
    const onBack = vi.fn();
    render(<VideoPlayer source={movie} onBack={onBack} />);
    await settle();
    await click('osd-back-button');
    expect(api.setFullScreen).toHaveBeenCalledWith({ fullscreen: false });
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
