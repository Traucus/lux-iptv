import React, { useEffect, useRef, useState } from 'react';
import { listeningMessages, readPlayerMessage, TRAILER_ORIGIN, trailerEmbedUrl } from './trailer-embed';

const FOCUSABLE = 'button, iframe, [href], [tabindex]:not([tabindex="-1"])';

/** Shown when the key is not a YouTube id or the player reports an error. */
export const TRAILER_FAILED = 'Este tráiler no se puede ver dentro de la app.';

/** How often, and how many times, the dialog asks the player for its events. */
const LISTEN_EVERY_MS = 250;
const LISTEN_TRIES = 40;

export interface TrailerDialogProps {
  trailerKey: string;
  title: string;
  onClose: () => void;
}

/**
 * Asks the embedded player for its events once it loads (IFrame API
 * "listening", repeated until the player answers) and reports whether it
 * sent `onError`. Only messages from the youtube-nocookie origin and from
 * this iframe's window count.
 */
function usePlayerError(iframe: React.RefObject<HTMLIFrameElement>, active: boolean): { failed: boolean; onLoad: () => void } {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const answered = useRef(false);

  useEffect(() => {
    if (!active) return;
    const onMessage = (event: MessageEvent): void => {
      const kind = readPlayerMessage(event, iframe.current?.contentWindow ?? null);
      if (!kind) return;
      answered.current = true;
      if (kind === 'error') setFailed(true);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [active, iframe]);

  useEffect(() => {
    if (!active || !loaded) return;
    let tries = 0;
    const ask = (): void => {
      const target = iframe.current?.contentWindow;
      if (!target || answered.current || tries >= LISTEN_TRIES) {
        clearInterval(timer);
        return;
      }
      tries += 1;
      for (const message of listeningMessages(1)) target.postMessage(message, TRAILER_ORIGIN);
    };
    const timer = setInterval(ask, LISTEN_EVERY_MS);
    ask();
    return () => clearInterval(timer);
  }, [active, loaded, iframe]);

  return { failed, onLoad: () => setLoaded(true) };
}

/**
 * TrailerDialog — the trailer inside the app (in-app trailer, fichas v2):
 * the YouTube embed (youtube-nocookie) in a modal, closed with ✕, a click
 * outside the video or Esc (while the focus is outside the video: the
 * iframe keeps its keys). The app never opens an external browser. Focus
 * stays inside the dialog and goes back to where it was on close. When the
 * player reports an error, the dialog says the trailer cannot be seen here.
 */
export function TrailerDialog({ trailerKey, title, onClose }: TrailerDialogProps): React.ReactElement {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const src = trailerEmbedUrl(trailerKey);
  const player = usePlayerError(iframeRef, src != null);

  useEffect(() => {
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== 'Tab' || !dialogRef.current) return;
      const items = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      const active = document.activeElement;
      if (event.shiftKey && (active === first || !dialogRef.current.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !dialogRef.current.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      previous?.focus();
    };
  }, [onClose]);

  const failed = !src || player.failed;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-6"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      data-testid="trailer-overlay"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={`Tráiler de ${title}`}
        className="w-full max-w-5xl flex flex-col gap-3"
      >
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-lg font-semibold text-white truncate">Tráiler · {title}</h2>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Cerrar tráiler"
            title="Cerrar"
            className="w-14 h-14 flex-shrink-0 rounded-full bg-white/20 hover:bg-white/30 border-2 border-white/60 text-white text-3xl leading-none flex items-center justify-center shadow-glass-lg focus:outline-none focus-visible:ring-4 focus-visible:ring-primary-500/70"
          >
            ✕
          </button>
        </div>
        {failed ? (
          <div className="w-full aspect-video rounded-xl bg-black border border-white/10 flex items-center justify-center p-6">
            <p className="text-base text-gray-200 text-center" role="alert">
              {TRAILER_FAILED}
            </p>
          </div>
        ) : (
          <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-black border border-white/10">
            <iframe
              ref={iframeRef}
              src={src ?? undefined}
              title={`Tráiler de ${title}`}
              className="absolute inset-0 w-full h-full"
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
              sandbox="allow-scripts allow-same-origin allow-presentation"
              onLoad={player.onLoad}
            />
          </div>
        )}
      </div>
    </div>
  );
}

export default TrailerDialog;
