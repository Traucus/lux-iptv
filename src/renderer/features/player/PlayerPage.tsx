import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useLeavePlayer } from '../../components/organisms/video-player/use-leave-player';
import { useQuery } from '@tanstack/react-query';
import { VideoPlayer } from '../../components/organisms/VideoPlayer';
import { getPosition, createPositionThrottler } from '../../db/playback-resume';
import { Season, resolveFirstEpisode } from './next-episode';
import type { Episode, CatalogItem } from '../../../shared/types/ipc';
import { createLuxAPI } from '../../lib/api';
import { Button } from '../../components/atoms/Button';
import { readTrackLanguages } from '../../components/organisms/video-player/track-language';
import { useReopen } from '../../components/organisms/video-player/use-reopen';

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

interface ResumeDialogProps {
  position: number;
  duration: number;
  onResume: () => void;
  onRestart: () => void;
}

const ResumeDialog: React.FC<ResumeDialogProps> = ({ position, duration, onResume, onRestart }) => {
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(0,0,0,0.9)',
        zIndex: 50,
      }}
    >
      <div
        style={{
          background: 'rgba(20,20,30,0.95)',
          border: '1px solid rgba(255,255,255,0.1)',
          borderRadius: '16px',
          padding: '32px',
          maxWidth: '400px',
          width: '90%',
          textAlign: 'center',
          boxShadow: '0 8px 32px rgba(0,0,0,0.4)',
        }}
      >
        <h2 style={{ margin: '0 0 16px', fontSize: '1.5rem', color: '#fff' }}>
          Resume Playback?
        </h2>
        <p style={{ margin: '0 0 24px', color: '#ccc', fontSize: '1rem' }}>
          You watched up to <strong>{formatTime(position)}</strong> of <strong>{formatTime(duration)}</strong>
        </p>
        <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
          <Button
            variant="glass"
            size="lg"
            onClick={onRestart}
            style={{ flex: 1 }}
          >
            Restart
          </Button>
          <Button
            variant="primary"
            size="lg"
            onClick={onResume}
            style={{ flex: 1 }}
          >
            Resume from {formatTime(position)}
          </Button>
        </div>
      </div>
    </div>
  );
};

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
    return () => {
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
        luxAPI.player.play({ type: playType, id: playId, ...readTrackLanguages() }),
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

  const reopen = useReopen(playbackSource);

  // Check resume position for VOD
  useEffect(() => {
    if (!playbackSource || playbackSource.type === 'live') return;

    getPosition(playbackSource.type, contentId).then((pos) => {
      if (pos && pos.position > 30 && pos.position < pos.duration - 30) {
        setResumePosition(pos.position);
        setResumeDuration(pos.duration);
        setShowResumeDialog(true);
      }
    });
  }, [playbackSource, contentId]);

  const handleResume = useCallback(() => {
    setShowResumeDialog(false);
    if (resumePosition == null) return;
    try {
      void createLuxAPI().player.seek({ time: resumePosition });
    } catch {
      // Seek is best-effort when luxAPI is incomplete.
    }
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
          if (playbackSource.type === 'live') return;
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
        onBack={leave.goBack}
        obscured={showResumeDialog}
        seasons={seasons}
        currentEpisode={currentEpisode}
        showNextEpisodeCard={playbackSource.type === 'episode'}
      />

      {showResumeDialog && resumePosition !== null && (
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