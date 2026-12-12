import React from 'react';
import { Badge } from '../atoms/Badge';

/**
 * DetailHeader — large backdrop with the title block of a movie or series:
 * poster, title, meta line (year, runtime, rating…), genres, synopsis,
 * actions and, when there is no TMDB data, one notice.
 * Falls back to a dark gradient if no backdrop image.
 */
export interface DetailHeaderProps {
  title: string;
  meta?: string[];
  genres?: string[];
  backdropUrl?: string | null;
  posterUrl?: string | null;
  overview?: string | null;
  overviewTestId?: string;
  /** Single notice shown under the title (e.g. "Sin datos de TMDB para este título"). */
  notice?: string | null;
  children?: React.ReactNode;
  className?: string;
}

export function DetailHeader({
  title,
  meta = [],
  genres = [],
  backdropUrl,
  posterUrl,
  overview,
  overviewTestId,
  notice,
  children,
  className = '',
}: DetailHeaderProps): React.ReactElement {
  return (
    <header
      className={`relative w-full min-h-[440px] overflow-hidden rounded-2xl ${className}`}
      aria-label={title}
    >
      {backdropUrl ? (
        <img
          src={backdropUrl}
          alt=""
          data-role="backdrop"
          className="absolute inset-0 w-full h-full object-cover object-top"
          loading="eager"
        />
      ) : (
        <div className="absolute inset-0 bg-gradient-to-br from-surface-200 via-surface-300 to-surface-400" />
      )}

      <div className="absolute inset-0 bg-gradient-to-t from-surface via-black/60 to-black/20" />
      <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/40 to-transparent" />

      <div className="relative z-10 min-h-[440px] flex items-end gap-6 p-8">
        {posterUrl ? (
          <img
            src={posterUrl}
            alt={title}
            data-role="poster"
            className="hidden sm:block w-44 aspect-[2/3] object-cover rounded-xl border border-white/10 shadow-glass-lg flex-shrink-0"
            loading="lazy"
          />
        ) : null}
        <div className="flex flex-col gap-3 max-w-3xl">
          <h1 className="text-display-md font-bold text-white leading-tight">{title}</h1>
          {meta.length > 0 ? (
            <p className="text-sm text-gray-300" data-testid="detail-meta">{meta.join(' · ')}</p>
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
            <p className="text-lg leading-relaxed text-gray-100 line-clamp-6" data-testid={overviewTestId}>
              {overview}
            </p>
          ) : null}
          {children ? <div className="flex flex-wrap items-center gap-3 pt-1">{children}</div> : null}
        </div>
      </div>
    </header>
  );
}

export default DetailHeader;
