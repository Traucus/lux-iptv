import React from 'react';
import { Badge } from '../atoms/Badge';

/**
 * DetailHeader — title block of a movie or series, over the page backdrop
 * (DetailBackdrop): large poster (about 300 px tall) with an optional
 * corner badge and a caption under it, title, tagline, meta line, genres,
 * synopsis, actions and, when there is no TMDB data, one notice. The dark
 * veil covers only this block, so the rest of the image shows.
 *
 * Height (fichas v2): the header fills the visible height of the content
 * area when the page opens. DetailBackdrop cancels the shell padding and
 * pads its content with `p-6` (1.5 rem on each side), so `100vh - 3rem` is
 * exactly the visible height. The top slot ("Volver") sits at the top and
 * the veil at the bottom (`flex-1` + `items-end`): the sections below start
 * right under the fold.
 */
export interface DetailHeaderProps {
  title: string;
  tagline?: string | null;
  meta?: string[];
  genres?: string[];
  posterUrl?: string | null;
  /** Corner badge on the poster (e.g. episodes not watched, or ✓). */
  posterBadge?: React.ReactNode;
  /** Line under the poster ("En progreso — T1 · E3", "Vista"). */
  posterCaption?: string | null;
  overview?: string | null;
  overviewTestId?: string;
  /** Single notice shown under the title (e.g. "Sin datos de TMDB para este título"). */
  notice?: string | null;
  /** Rendered at the top of the full-height block (e.g. "Volver"). */
  topSlot?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}

export function DetailHeader({
  title,
  tagline,
  meta = [],
  genres = [],
  posterUrl,
  posterBadge,
  posterCaption,
  overview,
  overviewTestId,
  notice,
  topSlot,
  children,
  className = '',
}: DetailHeaderProps): React.ReactElement {
  return (
    <header
      className={`w-full min-h-[calc(100vh-3rem)] flex flex-col ${className}`}
      aria-label={title}
      data-testid="detail-header"
    >
      {topSlot}
      <div className="flex-1 flex items-end">
        <div
          className="flex items-end gap-8 max-w-6xl p-6 rounded-2xl bg-black/55 backdrop-blur-sm border border-white/10"
          data-testid="detail-header-veil"
        >
          {posterUrl ? (
            <div className="hidden sm:flex flex-col gap-3 w-[200px] flex-shrink-0">
              <div className="relative">
                <img
                  src={posterUrl}
                  alt={title}
                  data-role="poster"
                  className="w-[200px] h-[300px] object-cover rounded-xl border border-white/10 shadow-glass-lg"
                  loading="eager"
                />
                {posterBadge}
              </div>
              {posterCaption ? (
                <p className="text-sm text-gray-200 text-center" data-testid="poster-caption">{posterCaption}</p>
              ) : null}
            </div>
          ) : null}
          <div className="flex flex-col gap-3 min-w-0">
            <h1 className="text-display-lg font-bold text-white leading-tight">{title}</h1>
            {tagline ? (
              <p className="text-lg italic text-gray-300" data-testid="detail-tagline">{tagline}</p>
            ) : null}
            {meta.length > 0 ? (
              <p className="text-base text-gray-300" data-testid="detail-meta">{meta.join(' · ')}</p>
            ) : null}
            {!posterUrl && posterCaption ? (
              <p className="text-sm text-gray-200" data-testid="poster-caption">{posterCaption}</p>
            ) : null}
            {genres.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {genres.map((genre) => (
                  <Badge key={genre} variant="default">{genre}</Badge>
                ))}
              </div>
            ) : null}
            {notice ? (
              <div>
                <Badge variant="warning">{notice}</Badge>
              </div>
            ) : null}
            {overview ? (
              <p className="text-lg leading-relaxed text-gray-100 line-clamp-6 max-w-4xl" data-testid={overviewTestId}>
                {overview}
              </p>
            ) : null}
            {children ? <div className="flex flex-wrap items-center gap-3 pt-1">{children}</div> : null}
          </div>
        </div>
      </div>
    </header>
  );
}

export default DetailHeader;
