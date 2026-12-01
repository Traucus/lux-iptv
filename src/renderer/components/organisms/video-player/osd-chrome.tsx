import React from 'react';
import { SeekBar } from '../../molecules/osd/SeekBar';
import { OsdTopBar } from '../../molecules/osd/OsdTopBar';
import { OsdControls, type OsdControlsProps } from '../../molecules/osd/OsdControls';
import { isLiveRewindEnabled, OSD_HWND_INSET } from '../../../features/player/player-chrome';
import type { PlaybackSource } from './types';

export type VideoPlayerOsdChromeProps = Omit<OsdControlsProps, 'skipDisabled'> & {
  sourceType: PlaybackSource['type'];
  title: string;
  currentTime: number;
  duration: number;
  buffered: Array<{ start: number; end: number }>;
  notice?: string | null;
  onSeek: (time: number) => void;
  onBack: () => void;
  /** Width the side panel takes at the right; the bands stop before it. */
  rightInset?: number;
};

const band: React.CSSProperties = {
  position: 'absolute',
  left: 0,
  right: 0,
  overflow: 'hidden',
  zIndex: 20,
};

/** The two OSD bands. The video surface stays between them while they show. */
export function VideoPlayerOsdChrome({
  sourceType,
  title,
  currentTime,
  duration,
  buffered,
  notice = null,
  onSeek,
  onBack,
  rightInset = 0,
  ...controls
}: VideoPlayerOsdChromeProps): React.ReactElement {
  return (
    <>
      <div data-testid="osd-chrome-top" style={{ ...band, right: rightInset, top: 0, height: OSD_HWND_INSET.top }}>
        <OsdTopBar
          title={title}
          resolution={undefined}
          audioTrack={controls.audioTracks.find((track) => track.selected)?.name}
          onBack={onBack}
          visible={true}
        />
        {notice && (
          <p
            role="status"
            data-testid="player-notice"
            style={{
              position: 'absolute',
              bottom: 2,
              left: 0,
              right: 0,
              margin: 0,
              textAlign: 'center',
              fontSize: '0.85rem',
              color: '#fca5a5',
              zIndex: 11,
            }}
          >
            {notice}
          </p>
        )}
      </div>

      <div
        data-testid="osd-chrome-bottom"
        style={{ ...band, right: rightInset, bottom: 0, height: OSD_HWND_INSET.bottom }}
      >
        {sourceType !== 'live' && (
          <div style={{ padding: '12px 24px 0' }}>
            <SeekBar
              currentTime={currentTime}
              duration={duration}
              buffered={buffered}
              onSeek={onSeek}
              disabled={duration <= 0}
            />
          </div>
        )}
        <OsdControls {...controls} skipDisabled={!isLiveRewindEnabled(sourceType)} />
      </div>
    </>
  );
}
