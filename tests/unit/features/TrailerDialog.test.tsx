// @vitest-environment happy-dom
/**
 * In-app trailer (fichas v2): the youtube-nocookie embed in a dialog, a key
 * that is not a YouTube id never becomes a URL, ✕ and Esc close it, focus
 * stays inside and returns on close.
 */
import { describe, it, expect, vi, beforeAll } from 'vitest';
import React from 'react';
import { act, fireEvent, render as rtlRender, screen } from '@testing-library/react';
import { TrailerDialog } from '../../../src/renderer/features/detail/TrailerDialog';
import { pageOrigin, readPlayerMessage, TRAILER_ORIGIN, trailerEmbedUrl } from '../../../src/renderer/features/detail/trailer-embed';
import { disableIframeLoading } from './render-screen';

function render(ui: React.ReactElement): ReturnType<typeof rtlRender> {
  return rtlRender(ui);
}

beforeAll(disableIframeLoading);

/** happy-dom gives an unloaded iframe no window: the test gives it one. */
function fakePlayerWindow(iframe: HTMLIFrameElement): Window {
  const player = { postMessage: vi.fn() } as unknown as Window;
  Object.defineProperty(iframe, 'contentWindow', { value: player, configurable: true });
  return player;
}

describe('trailerEmbedUrl', () => {
  it('builds the youtube-nocookie embed for an 11-character id, with the player API on', () => {
    expect(trailerEmbedUrl('dQw4w9WgXcQ', null)).toBe(
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0&modestbranding=1&enablejsapi=1',
    );
    expect(trailerEmbedUrl('dQw4w9WgXcQ', 'http://localhost:5173')).toBe(
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?autoplay=1&rel=0&modestbranding=1&enablejsapi=1&origin=http%3A%2F%2Flocalhost%3A5173',
    );
    expect(trailerEmbedUrl('a_b-C123456')).not.toBeNull();
  });

  it('reads only the player messages, defensively', () => {
    const player = {} as Window;
    const from = (data: unknown, origin = TRAILER_ORIGIN, source: unknown = player) =>
      readPlayerMessage({ origin, data, source: source as MessageEventSource }, player);
    expect(from('{"event":"onError","info":101}')).toBe('error');
    expect(from({ event: 'onError', info: 2 })).toBe('error');
    expect(from('{"event":"infoDelivery"}')).toBe('other');
    expect(from('{"event":"onError"}', 'https://www.youtube.com')).toBeNull();
    expect(from('{"event":"onError"}', TRAILER_ORIGIN, {})).toBeNull();
    expect(from('{"event":5}')).toBeNull();
    expect(from('null')).toBeNull();
    expect(from('{')).toBeNull();
    expect(from(42)).toBeNull();
    expect(from(`"${'x'.repeat(100_001)}"`)).toBeNull();
    expect(readPlayerMessage({ origin: TRAILER_ORIGIN, data: '{"event":"onError"}', source: null }, null)).toBeNull();
  });

  it('passes the page origin only when it is http(s)', () => {
    expect(pageOrigin('http://localhost:5173')).toBe('http://localhost:5173');
    expect(pageOrigin('https://app.example')).toBe('https://app.example');
    expect(pageOrigin('file://')).toBeNull();
    expect(pageOrigin('null')).toBeNull();
    expect(pageOrigin('')).toBeNull();
    expect(pageOrigin('https://a.example/path')).toBeNull();
  });

  it('rejects anything else', () => {
    for (const bad of ['', 'short', 'dQw4w9WgXcQx', '../../evil1', 'dQw4w9WgXc?', 'javascript:', 'dQw4w9WgX/Q']) {
      expect(trailerEmbedUrl(bad)).toBeNull();
    }
  });
});

describe('TrailerDialog', () => {
  it('renders a sandboxed iframe with the embed and no permanent note', () => {
    render(<TrailerDialog trailerKey="dQw4w9WgXcQ" title="Matrix" onClose={() => undefined} />);
    const iframe = screen.getByTitle('Tráiler de Matrix');
    expect(iframe.getAttribute('src')).toBe(trailerEmbedUrl('dQw4w9WgXcQ'));
    expect(iframe.getAttribute('src')).toContain('enablejsapi=1');
    expect(iframe.getAttribute('sandbox')).toBe('allow-scripts allow-same-origin allow-presentation');
    expect(iframe.getAttribute('referrerpolicy')).toBe('strict-origin-when-cross-origin');
    expect(iframe.getAttribute('allow')).toBe('autoplay; encrypted-media; picture-in-picture; fullscreen');
    expect(screen.queryByText(/Si no se reproduce/)).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('dialog').getAttribute('aria-modal')).toBe('true');
    // ✕ is large and visible.
    expect(screen.getByRole('button', { name: 'Cerrar tráiler' }).className).toContain('w-14 h-14');
  });

  it('shows the message, and stays open, when the player reports an error', () => {
    const onClose = vi.fn();
    render(<TrailerDialog trailerKey="dQw4w9WgXcQ" title="Matrix" onClose={onClose} />);
    const player = fakePlayerWindow(screen.getByTitle('Tráiler de Matrix') as HTMLIFrameElement);
    const send = (init: MessageEventInit): void => {
      act(() => {
        window.dispatchEvent(new MessageEvent('message', init));
      });
    };
    // Not the player: another origin, another window, garbage, other events.
    send({ origin: 'https://evil.example', source: player, data: '{"event":"onError","info":150}' });
    send({ origin: TRAILER_ORIGIN, source: window, data: '{"event":"onError","info":150}' });
    send({ origin: TRAILER_ORIGIN, source: player, data: 'not json' });
    send({ origin: TRAILER_ORIGIN, source: player, data: '{"event":"onReady"}' });
    expect(screen.queryByRole('alert')).toBeNull();

    send({ origin: TRAILER_ORIGIN, source: player, data: '{"event":"onError","info":150}' });
    expect(screen.getByRole('alert').textContent).toBe('Este tráiler no se puede ver dentro de la app.');
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar tráiler' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('asks the player for its events after it loads, until it answers', () => {
    vi.useFakeTimers();
    try {
      render(<TrailerDialog trailerKey="dQw4w9WgXcQ" title="Matrix" onClose={() => undefined} />);
      const iframe = screen.getByTitle('Tráiler de Matrix') as HTMLIFrameElement;
      const player = fakePlayerWindow(iframe);
      const post = vi.mocked(player.postMessage);
      fireEvent.load(iframe);
      expect(post).toHaveBeenCalledWith(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), TRAILER_ORIGIN);
      const sent = post.mock.calls.length;
      act(() => {
        vi.advanceTimersByTime(250);
      });
      expect(post.mock.calls.length).toBeGreaterThan(sent);
      act(() => {
        window.dispatchEvent(new MessageEvent('message', { origin: TRAILER_ORIGIN, source: player, data: { event: 'onReady' } }));
      });
      const answered = post.mock.calls.length;
      act(() => {
        vi.advanceTimersByTime(2000);
      });
      expect(post.mock.calls.length).toBe(answered);
    } finally {
      vi.useRealTimers();
    }
  });

  it('with an invalid key shows a message and no iframe', () => {
    render(<TrailerDialog trailerKey="<script>" title="Matrix" onClose={() => undefined} />);
    expect(document.querySelector('iframe')).toBeNull();
    expect(screen.getByRole('alert').textContent).toBe('Este tráiler no se puede ver dentro de la app.');
  });

  it('closes with ✕, with Esc and by clicking outside', () => {
    const onClose = vi.fn();
    render(<TrailerDialog trailerKey="dQw4w9WgXcQ" title="Matrix" onClose={onClose} />);
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar tráiler' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.click(screen.getByTestId('trailer-overlay'));
    fireEvent.click(screen.getByRole('dialog'));
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it('keeps the focus inside and gives it back on close', () => {
    const opener = document.createElement('button');
    document.body.appendChild(opener);
    opener.focus();
    const { unmount } = render(<TrailerDialog trailerKey="dQw4w9WgXcQ" title="Matrix" onClose={() => undefined} />);
    const close = screen.getByRole('button', { name: 'Cerrar tráiler' });
    const iframe = screen.getByTitle('Tráiler de Matrix');
    expect(document.activeElement).toBe(close);

    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(iframe);
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(close);
    opener.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(close);
    fireEvent.keyDown(document, { key: 'Enter' });

    unmount();
    expect(document.activeElement).toBe(opener);
    opener.remove();
  });
});
