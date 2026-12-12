import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useLeavePlayer } from '../../components/organisms/video-player/use-leave-player';
import { useQuery } from '@tanstack/react-query';
import { VideoPlayer } from '../../components/organisms/VideoPlayer';
import { getPosition } from '../../db/playback-resume';
import { createPositionThrottler } from '../../db/position-throttler';
import { Season, resolveFirstEpisode } from './next-episode';
import type { Episode, CatalogItem } from '../../../shared/types/ipc';
import { createLuxAPI } from '../../lib/api';
import { Button } from '../../components/atoms/Button';
import { playContent } from '../../components/organisms/video-player/stream-format';
import { useReopen } from '../../components/organisms/video-player/use-reopen';
import { ResumeDialog } from '../../components/organisms/video-player/resume-dialog';

/**
 * PlayerPage — Route handler for `/watch/:type/:id`.
 *
 * Design §7.10:
 * - URL params → catalog query → source resolution → VideoPlayer
 * - live vs VOD branching
 * - ResumeDialog for VOD content
 */

interface PlaybackSource {
  url: string;
  mediaFormat: 'hls' | 'mp4' | 'dash' | 'ts' | 'unknown';
  httpHeaders?: Record<string, string>;
  type: 'live' | 'movie' | 'episode';
  engine?: 'libmpv';
  title?: string;
  id?: number;
}

export const PlayerPage: React.FC = () => {
  const { type, id } = useParams<{ type: string; id: string }>();
  const navigate = useNavigate();
  const contentType = type as 'live' | 'movie' | 'series' | 'episode';
  const contentId = parseInt(id ?? '0', 10);
  const leave = useLeavePlayer(contentType);

  const [playbackSource, setPlaybackSource] = useState<PlaybackSource | null>(null);
  const [playFailed, setPlayFailed] = useState(false);
  const [diagnosis, setDiagnosis] = useState<{ kind: string } | null>(null);
  const [resumePosition, setResumePosition] = useState<number | null>(null);
  const [resumeDuration, setResumeDuration] = useState(0);
  const [showResumeDialog, setShowResumeDialog] = useState(false);
  const [resumeAt, setResumeAt] = useState<{ time: number } | null>(null);
  const [seasons, setSeasons] = useState<Season[]>([]);
  const [currentEpisode, setCurrentEpisode] = useState<Episode | null>(null);
  const [openAttempt, setOpenAttempt] = useState(0);
  const throttlerRef = useRef(createPositionThrottler());

  // Validate content type
  useEffect(() => {
    const validTypes: Array<'live' | 'movie' | 'series' | 'episode'> = ['live', 'movie', 'series', 'episode'];
    if (!validTypes.includes(contentType)) {
      navigate('/');
    }
  }, [contentType, navigate]);

  useEffect(() => {
    const throttler = throttlerRef.current;
    return () => {
      // No write after the player is gone; the last position only if it
      // moved (opening a title marked as watched and leaving keeps the mark).
      throttler.leave().catch(console.error);
      const player = createLuxAPI().player;
      void player.stop();
      // Leaving the player never leaves the window in fullscreen.
      void player.setFullScreen?.({ fullscreen: false });
    };
  }, []);

  // Catalog getById does not accept `episode` — those rows live in `episodes`
  // and are resolved by main in player:play.
  const { data: catalogItem, isLoading, error } = useQuery({
    queryKey: ['playback-source', contentType, contentId],
    queryFn: async () => {
      const luxAPI = createLuxAPI();
      const catalogType = contentType === 'live' || contentType === 'movie' || contentType === 'series'
        ? contentType
        : null;
      if (!catalogType) return null;
      const result = await luxAPI.catalog.getById({ type: catalogType, id: contentId });
      if (result.error) throw new Error(result.error.message);
      return result.data as CatalogItem | { series: CatalogItem; seasons: Season[] };
    },
    enabled: !!contentId && ['live', 'movie', 'series'].includes(contentType),
    retry: false,
  });

  // Origin play via in-process libmpv.
  useEffect(() => {
    if (contentType !== 'episode' && !catalogItem) return;
    let cancelled = false;
    setPlayFailed(false);
    setDiagnosis(null);
    setResumeAt(null);

    (async () => {
      const luxAPI = createLuxAPI();
      let playType: 'live' | 'movie' | 'episode' =
        contentType === 'live' ? 'live' : contentType === 'movie' ? 'movie' : 'episode';
      let playId = contentId;

      if (contentType === 'series') {
        const seriesData = catalogItem as { series: CatalogItem; seasons: Season[] };
        const firstEpisode = resolveFirstEpisode(seriesData.seasons ?? []);
        if (!firstEpisode) throw new Error('Series has no episodes');
        playType = 'episode';
        playId = firstEpisode.id;
        if (!cancelled) {
          setSeasons(seriesData.seasons);
          setCurrentEpisode(firstEpisode);
        }
      } else if (contentType === 'episode') {
        if (!cancelled) {
          setCurrentEpisode({
            id: contentId,
            seriesId: 0,
            name: '',
            url: '',
            season: 1,
            episode: 1,
            cover: null,
            addedAt: 0,
          });
        }
      }

      const [meta, played] = await Promise.all([
        luxAPI.player.getSource({ type: playType, id: playId }),
        playContent(playType, playId),
      ]);
      if (cancelled) return;
      const loadKind = (played.error?.details as { kind?: string } | undefined)?.kind;
      if (loadKind === 'libmpv-load-failed' || loadKind === 'libmpv-open-failed') {
        setDiagnosis({ kind: loadKind });
        setPlaybackSource({
          url: '',
          mediaFormat: meta.data?.mediaFormat ?? 'unknown',
          type: playType,
          engine: 'libmpv',
          title: meta.data?.title,
          id: playId,
        });
        return;
      }
      if (played.error) throw new Error(played.error.message);
      if (meta.error) throw new Error(meta.error.message);
      setPlaybackSource({
        url: '',
        mediaFormat: meta.data.mediaFormat,
        type: playType,
        engine: 'libmpv',
        title: meta.data.title,
        id: playId,
      });
    })().catch(() => {
      if (!cancelled) {
        setPlaybackSource(null);
        setDiagnosis(null);
        setPlayFailed(true);
      }
    });

    return () => {
      cancelled = true;
      void createLuxAPI().player.stop();
    };
  }, [catalogItem, contentType, contentId, openAttempt]);

  const reopen = useReopen(playbackSource, `${contentType}:${contentId}`);
  const handleOpened = useCallback(() => setDiagnosis(null), []);
  // Resuming needs something open: the question waits for it.
  const askResume = showResumeDialog && !diagnosis;

  // Check resume position for VOD
  useEffect(() => {
    if (!playbackSource || playbackSource.type === 'live') return;

    // A series route plays an episode: its position is saved under the episode.
    getPosition(playbackSource.type, playbackSource.id ?? contentId).then((pos) => {
      if (pos && pos.position > 30 && pos.position < pos.duration - 30) {
        setResumePosition(pos.position);
        setResumeDuration(pos.duration);
        setShowResumeDialog(true);
      }
    });
  }, [playbackSource, contentId]);

  const handleResume = useCallback(() => {
    setShowResumeDialog(false);
    // The player seeks, so a reopen in course also goes there.
    if (resumePosition != null) setResumeAt({ time: resumePosition });
  }, [resumePosition]);

  const handleRestart = useCallback(() => {
    setShowResumeDialog(false);
    setResumePosition(null);
  }, []);

  if (isLoading || (!playbackSource && !playFailed && !error && (contentType === 'episode' || catalogItem))) {
    return (
      <div
        className="min-h-screen bg-black flex items-center justify-center"
        data-testid="player-loading"
      >
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-primary-500 border-t-transparent rounded-full animate-spin" />
          <p className="text-gray-400">Loading...</p>
        </div>
      </div>
    );
  }

  if (error || playFailed || !playbackSource) {
    return (
      <div
        className="min-h-screen bg-black flex items-center justify-center"
        data-testid="player-error"
      >
        <div className="text-center">
          <p className="text-red-500 mb-4">Failed to load content</p>
          <Button variant="primary" onClick={() => navigate('/')}>
            Back to Home
          </Button>
        </div>
      </div>
    );
  }

  const throttler = throttlerRef.current;

  return (
    <div className="h-screen w-screen bg-black relative overflow-hidden" data-testid="player-shell">
      <VideoPlayer
        source={playbackSource}
        diagnosis={diagnosis}
        onEnded={() => {
          throttler.flush().catch(console.error);
        }}
        onError={(err) => {
          throttler.flush().catch(console.error);
          console.error('[PlayerPage] Playback error:', err);
        }}
        onTimeUpdate={(pos, dur) => {
          // Behind the resume question it plays from 0: that is not where they were.
          if (playbackSource.type === 'live' || showResumeDialog) return;
          const id =
            playbackSource.type === 'episode' && currentEpisode
              ? currentEpisode.id
              : contentId;
          throttler.throttle(playbackSource.type, id, pos, dur);
        }}
        onNextEpisode={(episode) => leave.playEpisode(episode.id)}
        onSelectChannel={leave.playChannel}
        onReopen={reopen}
        onRetryOpen={() => setOpenAttempt((attempt) => attempt + 1)}
        onOpened={handleOpened}
        resumeAt={resumeAt}
        onBack={leave.goBack}
        obscured={askResume}
        seasons={seasons}
        currentEpisode={currentEpisode}
        showNextEpisodeCard={playbackSource.type === 'episode'}
      />

      {askResume && resumePosition !== null && (
        <ResumeDialog
          position={resumePosition}
          duration={resumeDuration}
          onResume={handleResume}
          onRestart={handleRestart}
        />
      )}
    </div>
  );
};

export default PlayerPage;