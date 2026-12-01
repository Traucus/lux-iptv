import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  OSD_CONTROL_TITLES,
  SUBTITLE_OFF_SID,
  type AspectMode,
  type PlayerTrack,
} from '../../../../shared/player-chrome';
import { AspectRatioSelector } from './AspectRatioSelector';
import {
  AudioIcon,
  ExitFullscreenIcon,
  ForwardIcon,
  FullscreenIcon,
  OpenFileIcon,
  PauseIcon,
  PlayIcon,
  RewindIcon,
  SubtitlesIcon,
} from './icons';
import { OSD_BUTTON_STYLES, OsdButton } from './OsdButton';
import { TrackSelectorModal } from './TrackSelectorModal';

/**
 * OsdControls — bottom bar: skip, play/pause, audio, subtitles, fullscreen and
 * picture size. No parental lock button (deferred to F12).
 */
export interface OsdControlsProps {
  isPlaying: boolean;
  isFullscreen: boolean;
  audioTracks: PlayerTrack[];
  subtitleTracks: PlayerTrack[];
  aspectRatio: AspectMode;
  /** Live streams have no ±10 s. */
  skipDisabled?: boolean;
  /** Element the lists are drawn into; inline when `null`. */
  menuHost: HTMLElement | null;
  onRewind10: () => void;
  onPlayPause: () => void;
  onForward10: () => void;
  onAudioTrackChange: (id: number) => void;
  onSubtitleTrackChange: (id: number) => void;
  onAspectRatioChange: (mode: AspectMode) => void;
  onToggleFullscreen: () => void;
  onLoadSubtitle: () => void;
  onListOpenChange?: (open: boolean) => void;
  /** More buttons at the end of the bar (channel switching, Info). */
  extraButtons?: React.ReactNode;
}

type OpenList = 'audio' | 'subtitle' | 'aspect' | null;

const selectedId = (tracks: PlayerTrack[]): number | null =>
  tracks.find((track) => track.selected)?.id ?? null;

const skipTitle = (title: string, disabled: boolean): string =>
  disabled ? `${title} (not available on live TV)` : title;

export const OsdControls: React.FC<OsdControlsProps> = (props) => {
  const { audioTracks, subtitleTracks, menuHost, onListOpenChange, skipDisabled = false } = props;
  const [openList, setOpenList] = useState<OpenList>(null);
  const close = React.useCallback(() => setOpenList(null), []);
  const toggle = (list: Exclude<OpenList, null>) =>
    setOpenList((current) => (current === list ? null : list));

  useEffect(() => {
    onListOpenChange?.(openList !== null);
    return () => onListOpenChange?.(false);
  }, [openList, onListOpenChange]);

  const inHost = (menu: React.ReactElement) => (menuHost ? createPortal(menu, menuHost) : menu);
  const onlyOneAudio = audioTracks.length <= 1;

  // Tracks can disappear under an open list (next episode, a dropped stream). A
  // list that is not drawn must not stay "open": it would keep the video hidden.
  useEffect(() => {
    if (onlyOneAudio) setOpenList((current) => (current === 'audio' ? null : current));
  }, [onlyOneAudio]);

  return (
    <div
      style={{
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        padding: '12px 16px 16px',
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'center',
        gap: 12,
      }}
      data-testid="osd-controls"
    >
      <style>{OSD_BUTTON_STYLES}</style>
      <OsdButton
        icon={<RewindIcon />}
        label="-10 s"
        title={skipTitle(OSD_CONTROL_TITLES.rewind, skipDisabled)}
        testId="osd-rewind10"
        onClick={props.onRewind10}
        disabled={skipDisabled}
      />
      <OsdButton
        primary
        icon={props.isPlaying ? <PauseIcon /> : <PlayIcon />}
        label={props.isPlaying ? 'Pause' : 'Play'}
        title={OSD_CONTROL_TITLES.playPause}
        ariaLabel={props.isPlaying ? 'Pause' : 'Play'}
        testId="osd-play-pause"
        onClick={props.onPlayPause}
      />
      <OsdButton
        icon={<ForwardIcon />}
        label="+10 s"
        title={skipTitle(OSD_CONTROL_TITLES.forward, skipDisabled)}
        testId="osd-forward10"
        onClick={props.onForward10}
        disabled={skipDisabled}
      />
      <OsdButton
        icon={<AudioIcon />}
        label="Audio"
        title={onlyOneAudio ? `${OSD_CONTROL_TITLES.audio} (only one available)` : OSD_CONTROL_TITLES.audio}
        testId="osd-audio-button"
        expanded={openList === 'audio'}
        onClick={() => toggle('audio')}
        disabled={onlyOneAudio}
      />
      <OsdButton
        icon={<SubtitlesIcon />}
        label="Subtitles"
        title={OSD_CONTROL_TITLES.subtitle}
        testId="osd-subtitle-button"
        expanded={openList === 'subtitle'}
        onClick={() => toggle('subtitle')}
      />
      <OsdButton
        icon={<OpenFileIcon />}
        label="Open .srt"
        title={OSD_CONTROL_TITLES.loadSubtitle}
        testId="osd-load-subtitle"
        onClick={props.onLoadSubtitle}
      />
      <AspectRatioSelector
        current={props.aspectRatio}
        onChange={props.onAspectRatioChange}
        open={openList === 'aspect'}
        onOpenChange={(open) => setOpenList(open ? 'aspect' : null)}
        menuHost={menuHost}
      />
      <OsdButton
        icon={props.isFullscreen ? <ExitFullscreenIcon /> : <FullscreenIcon />}
        label={props.isFullscreen ? 'Exit' : 'Fullscreen'}
        title={props.isFullscreen ? OSD_CONTROL_TITLES.exitFullscreen : OSD_CONTROL_TITLES.fullscreen}
        testId="osd-fullscreen"
        onClick={props.onToggleFullscreen}
      />
      {props.extraButtons}

      {openList === 'audio' &&
        !onlyOneAudio &&
        inHost(
          <TrackSelectorModal
            title="Audio track"
            tracks={audioTracks}
            selectedId={selectedId(audioTracks)}
            onSelect={props.onAudioTrackChange}
            onClose={close}
          />,
        )}
      {openList === 'subtitle' &&
        inHost(
          <TrackSelectorModal
            title="Subtitles"
            tracks={subtitleTracks}
            selectedId={selectedId(subtitleTracks) ?? SUBTITLE_OFF_SID}
            onSelect={props.onSubtitleTrackChange}
            onClose={close}
            showOffOption
          />,
        )}
    </div>
  );
};

export default OsdControls;
