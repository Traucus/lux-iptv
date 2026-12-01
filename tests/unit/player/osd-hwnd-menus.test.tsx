// @vitest-environment happy-dom
import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';

void React;

import { VideoPlayerOsdChrome } from '../../../src/renderer/components/organisms/video-player/osd-chrome';

const noop = vi.fn();

function renderChrome(onListOpenChange: (open: boolean) => void = noop) {
  return render(
    <VideoPlayerOsdChrome
      sourceType="movie"
      title="Movie"
      currentTime={10}
      duration={100}
      buffered={[{ start: 0, end: 20 }]}
      isPlaying
      isFullscreen={false}
      audioTracks={[
        { id: 1, name: 'English', selected: true },
        { id: 2, name: 'Spanish' },
      ]}
      subtitleTracks={[{ id: 1, name: 'sub 1' }]}
      aspectRatio="fit"
      menuHost={null}
      onSeek={noop}
      onRewind10={noop}
      onPlayPause={noop}
      onForward10={noop}
      onAudioTrackChange={noop}
      onSubtitleTrackChange={noop}
      onAspectRatioChange={noop}
      onToggleFullscreen={noop}
      onBack={noop}
      onLoadSubtitle={noop}
      onListOpenChange={onListOpenChange}
    />,
  );
}

describe('OSD bands', () => {
  it('clips the chrome so nothing paints into the video area', () => {
    renderChrome();
    expect(screen.getByTestId('osd-chrome-bottom')).toHaveStyle({ overflow: 'hidden' });
    expect(screen.getByTestId('osd-chrome-top')).toHaveStyle({ overflow: 'hidden' });
  });
});

describe('OSD lists report that they are open', () => {
  it.each([
    ['osd-subtitle-button', () => screen.getByText('Off')],
    ['osd-audio-button', () => screen.getByRole('option', { name: /spanish/i })],
    ['aspect-ratio-button', () => screen.getByTestId('aspect-ratio-option-zoom')],
  ])('when %s opens and closes', (button, option) => {
    const onListOpenChange = vi.fn();
    renderChrome(onListOpenChange);
    fireEvent.click(screen.getByTestId(button));
    expect(onListOpenChange).toHaveBeenLastCalledWith(true);
    fireEvent.click(option());
    expect(onListOpenChange).toHaveBeenLastCalledWith(false);
  });

  it('keeps only one list open at a time', () => {
    renderChrome();
    fireEvent.click(screen.getByTestId('aspect-ratio-button'));
    fireEvent.mouseDown(screen.getByTestId('osd-audio-button'));
    fireEvent.click(screen.getByTestId('osd-audio-button'));
    expect(screen.queryByTestId('aspect-ratio-menu')).not.toBeInTheDocument();
    expect(screen.getByTestId('track-selector-modal')).toBeInTheDocument();
  });
});
