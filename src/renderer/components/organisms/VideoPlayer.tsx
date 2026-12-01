import React, { useRef, useState } from 'react';
import { surfaceInsets } from '../../features/player/player-chrome';
import { VideoPlayerOsdChrome } from './video-player/osd-chrome';
import { VideoPlayerOverlays } from './video-player/overlays';
import type { VideoPlayerProps } from './video-player/types';
import { useVideoPlayer } from './video-player/use-video-player';
import { useVideoSurface } from './video-player/use-video-surface';

/**
 * VideoPlayer — Fullscreen video player organism with OSD overlay.
 *
 * Hosts the in-process libmpv surface. Chromium hls.js / mpegts / native
 * `<video>` engines are not the product playback path.
 */

export type { PlaybackSource, VideoPlayerProps } from './video-player/types';

export const VideoPlayer: React.FC<VideoPlayerProps> = (props) => {
  const { source, diagnosis = null, onNextEpisode, obscured = false, className = '' } = props;
  const player = useVideoPlayer(props);
  const stageRef = useRef<HTMLDivElement>(null);
  // Lists are drawn over the whole player, not inside the bottom band.
  const [menuHost, setMenuHost] = useState<HTMLDivElement | null>(null);

  const nextCardVisible = player.showNextEpisodeCardState && player.nextEpisode !== null;
  const insets = surfaceInsets({ osdVisible: player.osdVisible, nextCardVisible });
  // Chromium cannot paint above the native video, so it moves out of the way.
  const covered = obscured || diagnosis !== null || player.engineState === 'error' || player.listOpen;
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
        engineState={player.engineState}
        diagnosis={diagnosis}
        errorMessage={player.errorMessage}
        osdVisible={player.osdVisible}
        sourceType={source.type}
        showNextEpisodeCardState={player.showNextEpisodeCardState}
        nextEpisode={player.nextEpisode}
        onWatchNow={() => {
          player.setShowNextEpisodeCardState(false);
          if (player.nextEpisode) onNextEpisode?.(player.nextEpisode);
        }}
        onDismiss={() => player.setShowNextEpisodeCardState(false)}
      />

      {player.osdVisible && (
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
        />
      )}
    </div>
  );
};

export default VideoPlayer;
