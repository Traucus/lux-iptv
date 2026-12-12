import React from 'react';
import { Badge } from '../atoms/Badge';

/**
 * DetailHeader — title block of a movie or series, over the page backdrop
 * (DetailBackdrop): poster, title, meta line (year, runtime, rating…),
 * genres, synopsis, actions and, when there is no TMDB data, one notice.
 * The dark veil covers only this block, so the rest of the image shows.
 */
export interface DetailHeaderProps {
  title: string;
  meta?: string[];
  genres?: string[];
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
  posterUrl,
  overview,
  overviewTestId,
  notice,
  children,
  className = '',
}: DetailHeaderProps): React.ReactElement {
  return (
    <header className={`w-full min-h-[60vh] flex items-end ${className}`} aria-label={title}>
      <div
        className="flex items-end gap-6 max-w-4xl p-6 rounded-2xl bg-black/55 backdrop-blur-sm border border-white/10"
        data-testid="detail-header-veil"
      >
        {posterUrl ? (
          <img
            src={posterUrl}
            alt={title}
            data-role="poster"
            className="hidden sm:block w-40 aspect-[2/3] object-cover rounded-xl border border-white/10 shadow-glass-lg flex-shrink-0"
            loading="lazy"
          />
        ) : null}
        <div className="flex flex-col gap-3 min-w-0">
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
