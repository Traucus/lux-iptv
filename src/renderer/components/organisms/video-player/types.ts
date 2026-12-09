import type { Season } from '../../../features/player/next-episode';
import type { Episode } from '../../../../shared/types/ipc';

export type PlaybackSource = {
  url: string;
  mediaFormat: 'hls' | 'mp4' | 'dash' | 'ts' | 'unknown';
  httpHeaders?: Record<string, string>;
  type: 'live' | 'movie' | 'episode';
  engine?: 'libmpv';
  /** Content name shown in the top bar. */
  title?: string;
  /** Catalog id of what plays; live channels use it to find their neighbours. */
  id?: number;
};

export type EngineState = 'idle' | 'loading' | 'playing' | 'recovering' | 'error';

export interface VideoPlayerProps {
  /** Playback source (URL, format, headers) */
  source: PlaybackSource;
  /** In-process libmpv load failure. No Chromium fallback. */
  diagnosis?: { kind: string } | null;
  /** Called when playback ends naturally */
  onEnded?: () => void;
  /** Called when a fatal playback error occurs */
  onError?: (error: Error) => void;
  /** Called periodically with current playback position and duration */
  onTimeUpdate?: (position: number, duration: number) => void;
  /** Navigate to the next episode */
  onNextEpisode?: (episode: Episode) => void;
  /** Series seasons for next-episode resolution (episode type only) */
  seasons?: Season[];
  /** Current episode for next-episode card (episode type only) */
  currentEpisode?: Episode | null;
  /** Whether to show next-episode card */
  showNextEpisodeCard?: boolean;
  /** Something outside the player must be seen above it: hide the video. */
  obscured?: boolean;
  /** Leave the player. Defaults to going back in history. */
  onBack?: () => void;
  /** Opens the same content again after a cut. Resolves to `true` when it plays. */
  onReopen?: () => Promise<boolean>;
  /** Tries the first open again after it failed. */
  onRetryOpen?: () => void;
  /** A content that had failed to open is playing now. */
  onOpened?: () => void;
  /** The person chose to continue from here. */
  resumeAt?: { time: number } | null;
  /** Plays another live channel in place of this one. */
  onSelectChannel?: (id: number) => void;
  /** Custom className */
  className?: string;
}
