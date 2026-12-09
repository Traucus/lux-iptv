import { useCallback, useEffect, useRef, useState } from 'react';
import { useIdleOSD } from '../../../hooks/useIdleOSD';
import { createLuxAPI } from '../../../lib/api';
import {
  isLiveRewindEnabled,
  type AspectMode,
  type PlayerTrack,
} from '../../../features/player/player-chrome';
import type { Episode, IpcResult } from '../../../../shared/types/ipc';
import type { EngineState, VideoPlayerProps } from './types';
import { usePlayerWindow } from './use-player-window';
import { usePlaybackRecovery } from './use-playback-recovery';
import { rememberAudioTrack, rememberSubtitleTrack } from './track-language';

const NOTICE_MS = 5000;

export function useVideoPlayer({
  source,
  diagnosis = null,
  onTimeUpdate,
  currentEpisode,
  showNextEpisodeCard = false,
  onBack,
  onReopen,
  onOpened,
  resumeAt = null,
}: VideoPlayerProps) {
  const [engineState, setEngineState] = useState<EngineState>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState<Array<{ start: number; end: number }>>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [audioTracks, setAudioTracks] = useState<PlayerTrack[]>([]);
  const [subtitleTracks, setSubtitleTracks] = useState<PlayerTrack[]>([]);
  const [aspectRatio, setAspectRatio] = useState<AspectMode>('fit');
  const [notice, setNotice] = useState<string | null>(null);
  const [nextEpisode, setNextEpisode] = useState<Episode | null>(null);
  const [showNextEpisodeCardState, setShowNextEpisodeCardState] = useState(false);

  const playerWindow = usePlayerWindow(onBack);
  const { syncFullscreen } = playerWindow;
  const seekTo = useCallback((time: number) => {
    try {
      void createLuxAPI().player.seek({ time });
    } catch {
      // Seek is best-effort when luxAPI is incomplete.
    }
  }, []);
  // mpv keeps `pause` from one file to the next.
  const markPlaying = useCallback(() => {
    setIsPlaying(true);
    try {
      void createLuxAPI().player.setPaused({ paused: false });
    } catch {
      // Tests without a full luxAPI still show it as running.
    }
  }, []);
  const { recovery, report, retry, retryOpen, cancel, noteSeek, endedEarly, settling, reopenOrRecover } =
    usePlaybackRecovery({
      sourceType: source.type,
      ...(onReopen ? { onReopen } : {}),
      onSeek: seekTo,
      onFinished: playerWindow.handleBack,
      onRecovered: markPlaying,
    });
  const recoveryPhase = useRef(recovery.phase);
  recoveryPhase.current = recovery.phase;

  // A content that did not open is tried again before saying so.
  const openFailed = diagnosis?.kind === 'libmpv-open-failed';
  useEffect(() => {
    if (!openFailed || !onReopen || !onOpened) return;
    void retryOpen().then((opened) => {
      if (opened) onOpened();
    });
    return cancel;
  }, [openFailed, diagnosis, onReopen, onOpened, retryOpen, cancel]);
  const { visible: idleVisible } = useIdleOSD(4000);
  // An open list must not vanish because the mouse stopped moving, and a notice
  // must be seen even if the OSD idled out behind a native dialog.
  const osdVisible = idleVisible || playerWindow.listOpen || notice !== null;

  const refreshTracks = useCallback(async () => {
    try {
      const api = createLuxAPI().player;
      const result = await api.getTracks();
      if (result && 'data' in result && result.data) {
        setAudioTracks(result.data.audio);
        setSubtitleTracks(result.data.subtitles);
      }
      const status = await api.getStatus?.();
      if (status && 'data' in status && status.data) {
        const pos = status.data.currentTime;
        const dur = status.data.duration;
        setCurrentTime(pos);
        setDuration(dur);
        setBuffered([{ start: 0, end: status.data.buffered }]);
        if (typeof status.data.fullscreen === 'boolean') syncFullscreen(status.data.fullscreen);
        // A cut reports nothing: writing that would lose where the person was.
        const holding = !status.data.ended && recoveryPhase.current === 'idle' && !settling();
        if (holding && pos > 0 && dur > 0) onTimeUpdate?.(pos, dur);
        // The next-episode card owns the end of an episode while it counts down.
        const cardOwnsEnd =
          showNextEpisodeCardRef.current && status.data.ended === 'eof' && !endedEarly();
        if (!diagnosis && !cardOwnsEnd) {
          report({
            ended: status.data.ended ?? null,
            stalled: status.data.stalled ?? false,
            currentTime: pos,
            duration: dur,
          });
        }
        if (
          showNextEpisodeCard &&
          source.type === 'episode' &&
          currentEpisode &&
          dur > 0 &&
          pos / dur >= 0.95
        ) {
          const next = await api.getNextEpisode?.({ episodeId: currentEpisode.id });
          if (next && 'data' in next && next.data) {
            setNextEpisode(next.data);
            setShowNextEpisodeCardState(true);
          }
        }
      }
    } catch {
      // Renderer tests and unload without luxAPI must still mount.
    }
  }, [onTimeUpdate, showNextEpisodeCard, source.type, currentEpisode, syncFullscreen, diagnosis, report, endedEarly, settling]);

  const showNextEpisodeCardRef = useRef(false);
  showNextEpisodeCardRef.current = showNextEpisodeCardState;

  // A cut episode must not count down to the next one.
  useEffect(() => {
    if (recovery.phase !== 'idle') setShowNextEpisodeCardState(false);
  }, [recovery.phase, showNextEpisodeCardState]);

  // Only a new playback resets the controls; mpv starts each one from scratch.
  useEffect(() => {
    setEngineState(diagnosis ? 'error' : 'playing');
    setIsPlaying(!diagnosis);
    setAspectRatio('fit');
    setNotice(null);
    setErrorMessage(diagnosis ? 'libmpv failed to load' : null);
  }, [source, diagnosis]);

  useEffect(() => {
    void refreshTracks();
    const poll = setInterval(() => {
      void refreshTracks();
    }, 1000);
    return () => clearInterval(poll);
  }, [source, refreshTracks]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  /** Runs a change in main and tells the person when it was not applied. */
  const requestChange = useCallback(
    async (request: () => Promise<IpcResult<unknown>>, failure: string): Promise<boolean> => {
      try {
        const result = await request();
        if (!result?.error) return true;
      } catch {
        // An unavailable bridge is reported like a rejected change.
      }
      setNotice(failure);
      return false;
    },
    [],
  );

  const handleSeek = useCallback(
    (time: number) => {
      setCurrentTime(time);
      noteSeek(time);
      seekTo(time);
    },
    [noteSeek, seekTo],
  );

  useEffect(() => {
    if (resumeAt) handleSeek(resumeAt.time);
  }, [resumeAt, handleSeek]);

  const handleRewind10 = useCallback(() => {
    if (!isLiveRewindEnabled(source.type)) return;
    handleSeek(Math.max(0, currentTime - 10));
  }, [currentTime, handleSeek, source.type]);

  const handleForward10 = useCallback(() => {
    if (!isLiveRewindEnabled(source.type)) return;
    const next = currentTime + 10;
    handleSeek(duration > 0 ? Math.min(duration, next) : next);
  }, [currentTime, duration, handleSeek, source.type]);

  const handlePlayPause = useCallback(() => {
    setIsPlaying((playing) => {
      const nextPlaying = !playing;
      try {
        void createLuxAPI().player.setPaused({ paused: !nextPlaying });
      } catch {
        // Tests without a full luxAPI still toggle the OSD icon.
      }
      return nextPlaying;
    });
  }, []);

  const handleAudioTrackChange = useCallback(
    async (aid: number) => {
      const changed = await requestChange(
        () => createLuxAPI().player.setAudioTrack({ aid }),
        'Could not change the audio track',
      );
      if (changed) rememberAudioTrack(aid, audioTracks);
      await refreshTracks();
    },
    [requestChange, refreshTracks, audioTracks],
  );

  const handleSubtitleTrackChange = useCallback(
    async (sid: number) => {
      const changed = await requestChange(
        () => createLuxAPI().player.setSubtitleTrack({ sid }),
        'Could not change the subtitle',
      );
      if (changed) rememberSubtitleTrack(sid, subtitleTracks);
      await refreshTracks();
    },
    [requestChange, refreshTracks, subtitleTracks],
  );

  const handleAspectChange = useCallback(
    async (mode: AspectMode) => {
      const changed = await requestChange(
        () => createLuxAPI().player.setAspect({ mode }),
        'Could not change the picture size',
      );
      if (changed) setAspectRatio(mode);
    },
    [requestChange],
  );

  const handleLoadSubtitle = useCallback(async () => {
    await requestChange(() => createLuxAPI().player.pickSubtitle(), 'Could not load the subtitle file');
    await refreshTracks();
  }, [requestChange, refreshTracks]);

  return {
    ...playerWindow,
    engineState,
    errorMessage,
    currentTime,
    duration,
    buffered,
    isPlaying,
    audioTracks,
    subtitleTracks,
    aspectRatio,
    notice,
    nextEpisode,
    showNextEpisodeCardState,
    setShowNextEpisodeCardState,
    osdVisible,
    recovery,
    retryRecovery: retry,
    reopenOrRecover,
    handleSeek,
    handleRewind10,
    handleForward10,
    handlePlayPause,
    handleAudioTrackChange,
    handleSubtitleTrackChange,
    handleAspectChange,
    handleLoadSubtitle,
  };
}
