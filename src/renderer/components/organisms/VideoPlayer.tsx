import React, { useEffect, useRef, useState } from 'react';
import { surfaceInsets } from '../../features/player/player-chrome';
import { SIDE_PANEL_MIN_WINDOW, SIDE_PANEL_WIDTH } from '../../../shared/player-chrome';
import { VideoPlayerOsdChrome } from './video-player/osd-chrome';
import { OsdExtraButtons } from './video-player/osd-extra-buttons';
import { VideoPlayerOverlays } from './video-player/overlays';
import { RecoveryOverlay } from './video-player/recovery-overlay';
import { ChannelsPanel, InfoPanel } from './video-player/side-panel';
import type { VideoPlayerProps } from './video-player/types';
import { usePlayerPanels } from './video-player/use-player-panels';
import { useVideoPlayer } from './video-player/use-video-player';
import { useVideoSurface } from './video-player/use-video-surface';

/**
 * VideoPlayer — Fullscreen video player organism with OSD overlay.
 *
 * Hosts the in-process libmpv surface. Chromium hls.js / mpegts / native
 * `<video>` engines are not the product playback path.
 */

export type { PlaybackSource, VideoPlayerProps } from './video-player/types';

/** Follows resizes, so the panel rule applies while the window changes. */
function useWindowWidth(): number {
  const [width, setWidth] = useState(() => window.innerWidth);
  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return width;
}

export const VideoPlayer: React.FC<VideoPlayerProps> = (props) => {
  const { source, diagnosis = null, onNextEpisode, onSelectChannel, onRetryOpen, obscured = false, className = '' } = props;
  const player = useVideoPlayer(props);
  const liveId = source.type === 'live' && source.id !== undefined ? source.id : null;
  const panels = usePlayerPanels({
    liveId,
    ...(onSelectChannel ? { onSelectChannel } : {}),
    setPanelOpen: player.setPanelOpen,
    listOpen: player.listOpen,
  });
  const windowWidth = useWindowWidth();
  const stageRef = useRef<HTMLDivElement>(null);
  // Lists are drawn over the whole player, not inside the bottom band.
  const [menuHost, setMenuHost] = useState<HTMLDivElement | null>(null);

  const panelOpen = panels.panel !== null;
  // A panel is read while the video plays: the OSD stays so the bar does not jump.
  const osdVisible = player.osdVisible || panelOpen;
  const nextCardVisible = player.showNextEpisodeCardState && player.nextEpisode !== null;
  const insets = surfaceInsets({ osdVisible, nextCardVisible, panelOpen });
  const retrying = player.recovery.phase === 'reconnecting';
  // While a failed open is being retried, its message waits.
  const shownDiagnosis = retrying ? null : diagnosis;
  const narrowForPanel = panelOpen && windowWidth < SIDE_PANEL_MIN_WINDOW;
  // Chromium cannot paint above the native video, so it moves out of the way.
  const covered =
    obscured ||
    diagnosis !== null ||
    player.engineState === 'error' ||
    player.listOpen ||
    player.recovery.phase !== 'idle' ||
    narrowForPanel;
  useVideoSurface(stageRef, !covered);

  return (
    <div
      ref={setMenuHost}
      className={`video-player ${className}`.trim()}
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        background: '#000',
        overflow: 'hidden',
      }}
      data-testid="video-player"
    >
      <div
        ref={stageRef}
        style={{ position: 'absolute', left: 0, ...insets, background: '#000' }}
        data-testid="libmpv-surface"
        aria-label="libmpv surface"
      />

      <VideoPlayerOverlays
        engineState={retrying ? 'playing' : player.engineState}
        diagnosis={shownDiagnosis}
        errorMessage={player.errorMessage}
        osdVisible={osdVisible}
        sourceType={source.type}
        showNextEpisodeCardState={player.showNextEpisodeCardState}
        nextEpisode={player.nextEpisode}
        onWatchNow={() => {
          player.setShowNextEpisodeCardState(false);
          if (player.nextEpisode) onNextEpisode?.(player.nextEpisode);
        }}
        onDismiss={() => player.setShowNextEpisodeCardState(false)}
        onBack={player.handleBack}
        {...(onRetryOpen ? { onRetryOpen } : {})}
      />

      {shownDiagnosis === null && (
        <RecoveryOverlay
          recovery={player.recovery}
          onRetry={() => void player.retryRecovery()}
          onBack={player.handleBack}
        />
      )}

      {osdVisible && (
        <VideoPlayerOsdChrome
          sourceType={source.type}
          title={source.title ?? (source.type === 'live' ? 'Live TV' : 'Video')}
          currentTime={player.currentTime}
          duration={player.duration}
          buffered={player.buffered}
          notice={player.notice}
          isPlaying={player.isPlaying}
          isFullscreen={player.isFullscreen}
          audioTracks={player.audioTracks}
          subtitleTracks={player.subtitleTracks}
          aspectRatio={player.aspectRatio}
          menuHost={menuHost}
          rightInset={panelOpen ? SIDE_PANEL_WIDTH : 0}
          onSeek={player.handleSeek}
          onBack={player.handleBack}
          onRewind10={player.handleRewind10}
          onPlayPause={player.handlePlayPause}
          onForward10={player.handleForward10}
          onAudioTrackChange={player.handleAudioTrackChange}
          onSubtitleTrackChange={player.handleSubtitleTrackChange}
          onAspectRatioChange={player.handleAspectChange}
          onToggleFullscreen={player.toggleFullscreen}
          onLoadSubtitle={player.handleLoadSubtitle}
          onListOpenChange={player.handleListOpenChange}
          extraButtons={
            <OsdExtraButtons
              live={liveId !== null}
              panel={panels.panel}
              previousId={panels.channels.previousId}
              nextId={panels.channels.nextId}
              onSelectChannel={panels.selectChannel}
              onTogglePanel={panels.togglePanel}
            />
          }
        />
      )}

      {panels.panel === 'channels' && liveId !== null && (
        <ChannelsPanel
          currentId={liveId}
          groups={panels.channels.groups}
          browseGroup={panels.channels.browseGroup}
          channels={panels.channels.browseChannels}
          onBrowseGroup={(title) => void panels.channels.setBrowseGroup(title)}
          onSelect={panels.selectChannel}
          onClose={panels.closePanel}
        />
      )}
      {panels.panel === 'info' && (
        <InfoPanel
          onClose={panels.closePanel}
          {...(liveId !== null && props.onReopen ? { onReopen: player.reopenOrRecover } : {})}
        />
      )}
    </div>
  );
};

export default VideoPlayer;
