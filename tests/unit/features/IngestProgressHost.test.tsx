// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { render, screen, act, fireEvent } from '@testing-library/react';

void React;

const progressListeners: Array<(p: Record<string, unknown>) => void> = [];

const mockApi = vi.hoisted(() => ({
  ingest: {
    cancel: vi.fn(),
    onProgress: (cb: (p: Record<string, unknown>) => void) => {
      progressListeners.push(cb);
      return () => {
        const i = progressListeners.indexOf(cb);
        if (i >= 0) progressListeners.splice(i, 1);
      };
    },
  },
}));

vi.mock('../../../src/renderer/lib/api', () => ({
  createLuxAPI: () => mockApi,
}));

import { IngestProgressHost, claimIngestOverlay } from '../../../src/renderer/features/ingest/IngestProgressHost';

function renderHost(path = '/') {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[path]}>
        <IngestProgressHost />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  progressListeners.length = 0;
  mockApi.ingest.cancel.mockReset();
  mockApi.ingest.cancel.mockResolvedValue({ data: undefined });
});

describe('IngestProgressHost', () => {
  it('renders nothing until progress arrives', () => {
    renderHost();
    expect(screen.queryByRole('dialog', { name: /ingestion progress/i })).toBeNull();
  });

  it('does not stack a second overlay while the ingest page shows its own', () => {
    renderHost('/ingest');
    let release: () => void = () => undefined;
    act(() => {
      release = claimIngestOverlay('job-ingest-page');
      progressListeners[0]?.({
        jobId: 'job-ingest-page',
        phase: 'FETCH',
        live: 1,
        movies: 0,
        series: 0,
        radio: 0,
        total: 1,
      });
    });
    expect(screen.queryByRole('dialog', { name: /ingestion progress/i })).toBeNull();
    act(() => release());
    expect(screen.getByRole('dialog', { name: /ingestion progress/i })).toBeTruthy();
  });

  it('does not let the DONE timer of one attempt clear the next one', () => {
    vi.useFakeTimers();
    try {
      renderHost();
      const base = { live: 0, movies: 0, series: 0, radio: 0, total: 1 };
      act(() => progressListeners[0]?.({ ...base, jobId: 'first', phase: 'DONE' }));
      act(() => progressListeners[0]?.({ ...base, jobId: 'second', phase: 'FETCH' }));
      act(() => {
        vi.advanceTimersByTime(2500);
      });
      expect(screen.getByText('Processing IPTV Playlist…')).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('dismisses itself two seconds after DONE', () => {
    vi.useFakeTimers();
    try {
      renderHost();
      act(() => progressListeners[0]?.({ phase: 'DONE', live: 1, movies: 0, series: 0, radio: 0, total: 1 }));
      expect(screen.getByText('Ingestion Complete!')).toBeTruthy();
      act(() => {
        vi.advanceTimersByTime(2000);
      });
      expect(screen.queryByRole('dialog', { name: /ingestion progress/i })).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows live counts from ingest:progress and stays mounted', () => {
    renderHost();
    act(() => {
      progressListeners[0]?.({
        phase: 'PERSIST',
        live: 10,
        movies: 20,
        series: 5,
        radio: 0,
        total: 35,
      });
    });
    expect(screen.getByRole('dialog', { name: /ingestion progress/i })).toBeTruthy();
    expect(screen.getByText('Processing IPTV Playlist…')).toBeTruthy();
    expect(screen.getByText('10')).toBeTruthy();
    expect(screen.getByText('20')).toBeTruthy();
    expect(screen.getByText('5')).toBeTruthy();
    expect(screen.queryByText('Ingestion Complete!')).toBeNull();
  });

  it('shows failure with a close action and does not stay blocked', () => {
    renderHost();
    act(() => {
      progressListeners[0]?.({
        phase: 'ERROR',
        live: 0,
        movies: 0,
        series: 0,
        radio: 0,
        total: 0,
        message: 'Catalog write failed',
      });
    });
    expect(screen.getByText('Ingestion Failed')).toBeTruthy();
    expect(screen.getByText('Catalog write failed')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: /ingestion progress/i })).toBeNull();
  });

  it('shows cancelled copy and never success', () => {
    renderHost();
    act(() => {
      progressListeners[0]?.({
        phase: 'CANCELLED',
        live: 2,
        movies: 0,
        series: 0,
        radio: 0,
        total: 2,
      });
    });
    expect(screen.getByText('Ingestion Cancelled')).toBeTruthy();
    expect(screen.queryByText('Ingestion Complete!')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy();
  });

  it('cancels a running attempt by jobId and waits for CANCELLED', () => {
    renderHost();
    act(() => {
      progressListeners[0]?.({
        phase: 'FETCH',
        jobId: 'job-refresh',
        live: 1,
        movies: 0,
        series: 0,
        radio: 0,
        total: 4,
      });
    });
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(mockApi.ingest.cancel).toHaveBeenCalledWith({ jobId: 'job-refresh' });
    expect(screen.getByRole('dialog', { name: /ingestion progress/i })).toBeTruthy();
    expect(screen.getByText('Processing IPTV Playlist…')).toBeTruthy();
    expect(screen.queryByText('Ingestion Complete!')).toBeNull();
    expect(screen.queryByText('Ingestion Cancelled')).toBeNull();

    act(() => {
      progressListeners[0]?.({
        phase: 'CANCELLED',
        jobId: 'job-refresh',
        live: 1,
        movies: 0,
        series: 0,
        radio: 0,
        total: 4,
      });
    });
    expect(screen.getByText('Ingestion Cancelled')).toBeTruthy();
    expect(screen.queryByText('Ingestion Complete!')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: /ingestion progress/i })).toBeNull();
    expect(mockApi.ingest.cancel).toHaveBeenCalledTimes(1);
  });

  it('does not offer cancel when a running payload has no jobId', () => {
    renderHost();
    act(() => {
      progressListeners[0]?.({
        phase: 'FETCH',
        live: 1,
        movies: 0,
        series: 0,
        radio: 0,
        total: 2,
      });
    });
    expect(screen.getByRole('dialog', { name: /ingestion progress/i })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();
    expect(mockApi.ingest.cancel).not.toHaveBeenCalled();
  });

  it('keeps the running overlay after cancel and shows ERROR instead of success', () => {
    renderHost();
    act(() => {
      progressListeners[0]?.({
        phase: 'PERSIST',
        jobId: 'job-err',
        live: 0,
        movies: 0,
        series: 0,
        radio: 0,
        total: 1,
      });
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(mockApi.ingest.cancel).toHaveBeenCalledWith({ jobId: 'job-err' });
    expect(screen.getByRole('dialog', { name: /ingestion progress/i })).toBeTruthy();
    act(() => {
      progressListeners[0]?.({
        phase: 'ERROR',
        jobId: 'job-err',
        live: 0,
        movies: 0,
        series: 0,
        radio: 0,
        total: 1,
        message: 'Cancel failed',
      });
    });
    expect(screen.getByText('Ingestion Failed')).toBeTruthy();
    expect(screen.getByText('Cancel failed')).toBeTruthy();
    expect(screen.queryByText('Ingestion Complete!')).toBeNull();
    expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();
  });
});
