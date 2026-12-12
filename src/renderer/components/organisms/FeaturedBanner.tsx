import React, { useEffect, useState } from 'react';
import { HeroBanner } from './HeroBanner';
import type { HeroMetadataData } from '../molecules/HeroMetadata';

export const FEATURED_ROTATION_MS = 8000;

export interface FeaturedSlide {
  key: string;
  data: HeroMetadataData;
  backdropUrl: string | null;
}

export interface FeaturedBannerProps {
  slides: readonly FeaturedSlide[];
  onPlay: (index: number) => void;
  onMoreInfo: (index: number) => void;
  intervalMs?: number;
}

/**
 * FeaturedBanner — rotates the Inicio banner every 8 s, pauses while the
 * pointer is over it, and offers one dot per slide to jump to it. Play and
 * More Info always act on the slide shown.
 */
export function FeaturedBanner({
  slides,
  onPlay,
  onMoreInfo,
  intervalMs = FEATURED_ROTATION_MS,
}: FeaturedBannerProps): React.ReactElement | null {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const count = slides.length;
  const current = count > 0 ? Math.min(index, count - 1) : 0;

  useEffect(() => {
    if (paused || count < 2) return undefined;
    const timer = window.setTimeout(() => setIndex((current + 1) % count), intervalMs);
    return () => window.clearTimeout(timer);
  }, [paused, count, current, intervalMs]);

  const slide = slides[current];
  if (!slide) return null;

  return (
    <div
      className="relative"
      data-testid="featured-banner"
      data-index={current}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <HeroBanner
        key={slide.key}
        data={slide.data}
        backdropUrl={slide.backdropUrl}
        onPlay={() => onPlay(current)}
        onMoreInfo={() => onMoreInfo(current)}
      />
      {count > 1 ? (
        <div className="absolute bottom-4 right-6 z-20 flex gap-2" role="group" aria-label="Destacados">
          {slides.map((entry, dot) => (
            <button
              key={entry.key}
              type="button"
              aria-label={`Ver destacado ${dot + 1}: ${entry.data.title}`}
              aria-current={dot === current ? 'true' : undefined}
              onClick={() => setIndex(dot)}
              className={`h-2.5 rounded-full transition-all ${dot === current ? 'w-6 bg-white' : 'w-2.5 bg-white/40 hover:bg-white/70'}`}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

export default FeaturedBanner;
