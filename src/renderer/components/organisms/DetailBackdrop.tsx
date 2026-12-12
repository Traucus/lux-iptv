import React from 'react';

/**
 * DetailBackdrop — page frame of a movie or series detail. The backdrop
 * covers the whole visible content area and stays in place while the page
 * scrolls; it fades to dark at the bottom. Without an image it is a dark
 * gradient.
 *
 * Technique: the frame cancels the shell padding (`-m-6`), and the image
 * layer is sticky with the viewport height and an equal negative bottom
 * margin, so it takes no room and the content flows over it. It only sticks
 * inside the scrolling `<main>`, so the sidebar is never covered.
 *
 * The sticky offset is `-top-6`, not `top-0`: browsers measure a sticky
 * offset from the scroll container's content box (scrollport minus its
 * padding), and `<main>` has `p-6`. `top-0` would pin the layer 1.5rem
 * below the top (a dark band above, the fade cut below); `-top-6` pins it
 * at the very top of the scrollport, where the `h-screen` layer fills it.
 * `transform-gpu` keeps the image on its own layer while the page scrolls.
 */
export interface DetailBackdropProps {
  backdropUrl?: string | null;
  children: React.ReactNode;
  className?: string;
}

export function DetailBackdrop({ backdropUrl, children, className = '' }: DetailBackdropProps): React.ReactElement {
  return (
    <div className={`relative -m-6 min-h-screen ${className}`} data-testid="detail-frame">
      <div
        className="sticky -top-6 h-screen w-full -mb-[100vh] overflow-hidden pointer-events-none transform-gpu will-change-transform"
        aria-hidden="true"
        data-testid="detail-backdrop"
      >
        {backdropUrl ? (
          <img
            src={backdropUrl}
            alt=""
            data-role="backdrop"
            className="w-full h-full object-cover object-top"
            loading="eager"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-surface-200 via-surface-300 to-surface" data-role="backdrop-fallback" />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-transparent from-35% via-surface/60 to-surface" />
      </div>
      <div className="relative z-10 p-6">{children}</div>
    </div>
  );
}

export default DetailBackdrop;
