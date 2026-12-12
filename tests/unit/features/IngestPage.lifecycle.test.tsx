// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { render, screen, fireEvent, waitFor, renderHook, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('react-tv-space-navigation', () => ({
  SpatialNavigationFocusableView: ({ children, ...rest }: { children: React.ReactNode }) =>
    React.createElement('div', rest, children),
  SpatialNavigationRoot: ({ children }: { children: React.ReactNode }) =>
    React.createElement(React.Fragment, null, children),
  SpatialNavigationNode: ({ children }: { children: React.ReactNode }) =>
    React.createElement(React.Fragment, null, children),
  SpatialNavigationView: ({ children }: { children: React.ReactNode }) =>
    React.createElement(React.Fragment, null, children),
}));

const progressListeners = vi.hoisted(() => ({ current: [] as Array<(progress: Record<string, unknown>) => void> }));

const mockApi = vi.hoisted(() => ({
  ingest: {
    start: vi.fn(),
    refresh: vi.fn(),
    cancel: vi.fn(),
    getProgress: vi.fn(),
    onProgress: vi.fn((cb: (progress: Record<string, unknown>) => void) => {
      progressListeners.current.push(cb);
      return () => undefined;
    }),
  },
  catalog: { list: vi.fn(), getById: vi.fn() },
  enrichment: { getStatus: vi.fn() },
  tmdb: { setKey: vi.fn(), hasKey: vi.fn(), clearKey: vi.fn() },
  epg: { nowNext: vi.fn().mockResolvedValue({ data: { items: [] } }) },
  config: {
    saveCredentials: vi.fn().mockResolvedValue({ data: { ok: true } }),
    loadCredentials: vi.fn().mockResolvedValue({ data: null }),
    hasSource: vi.fn().mockResolvedValue({ data: { configured: false } }),
    sourceSummary: vi.fn().mockResolvedValue({ data: { configured: false } }),
  },
}));

vi.mock('../../../src/renderer/lib/api', () => ({
  createLuxAPI: () => mockApi,
}));

import { IngestPage } from '../../../src/renderer/features/ingest/IngestPage.tsx';
import { useIngestProgress } from '../../../src/renderer/queries/use-ingest';

function setup() {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
  const wrapper = ({ children }: { children: React.ReactNode }) =>
    React.createElement(
      QueryClientProvider,
      { client: qc },
      React.createElement(MemoryRouter, { initialEntries: ['/ingest'] }, children),
    );
  return { qc, wrapper };
}

beforeEach(() => {
  progressListeners.current = [];
  vi.clearAllMocks();
  mockApi.config.sourceSummary.mockResolvedValue({ data: { configured: false } });
  mockApi.config.hasSource.mockResolvedValue({ data: { configured: false } });
  mockApi.config.loadCredentials.mockResolvedValue({ data: null });
  mockApi.config.saveCredentials.mockResolvedValue({ data: { ok: true } });
  mockApi.tmdb.hasKey.mockResolvedValue({ data: false });
});

describe('IngestPage lifecycle', () => {
  async function startM3u(wrapper: ReturnType<typeof setup>['wrapper']): Promise<void> {
    mockApi.ingest.start.mockResolvedValue({ data: { jobId: 'job-life' } });
    mockApi.ingest.cancel.mockResolvedValue({ data: undefined });
    render(<IngestPage />, { wrapper });
    fireEvent.change(document.getElementById('cf-url') as HTMLInputElement, { target: { value: 'https://example.com/p.m3u' } });
    fireEvent.change(document.getElementById('cf-listname') as HTMLInputElement, { target: { value: 'L' } });
    fireEvent.click(screen.getByRole('button', { name: /Cargar lista/i }));
    await waitFor(() => expect(screen.getByRole('dialog', { name: /Progreso de la carga/i })).toBeTruthy());
  }

  it('keeps processing copy while running and shows cancelled instead of complete', async () => {
    const { wrapper } = setup();
    await startM3u(wrapper);
    expect(screen.getByText('Procesando la lista IPTV…')).toBeTruthy();
    expect(screen.queryByText('¡Lista cargada!')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(mockApi.ingest.cancel).toHaveBeenCalledWith({ jobId: 'job-life' }));
    expect(screen.getByRole('dialog', { name: /Progreso de la carga/i })).toBeTruthy();
    act(() => {
      progressListeners.current[0]?.({ phase: 'CANCELLED', live: 1, movies: 0, series: 0, radio: 0, total: 1 });
    });
    expect(screen.getByText('Carga cancelada')).toBeTruthy();
    expect(screen.queryByText('¡Lista cargada!')).toBeNull();
  });

  it('shows failure, retry, and a close action', async () => {
    const { wrapper } = setup();
    await startM3u(wrapper);
    act(() => {
      progressListeners.current[0]?.({
        phase: 'ERROR', live: 0, movies: 0, series: 0, radio: 0, total: 0, message: 'Provider refused the connection',
      });
    });
    expect(screen.getByText('Error al cargar la lista')).toBeTruthy();
    expect(screen.getByText('Provider refused the connection')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    expect(screen.queryByRole('dialog', { name: /Progreso de la carga/i })).toBeNull();
  });

  it('resubmits the same source on retry and does not treat the failure as success', async () => {
    const { wrapper } = setup();
    await startM3u(wrapper);
    act(() => {
      progressListeners.current[0]?.({
        phase: 'ERROR',
        live: 0,
        movies: 0,
        series: 0,
        radio: 0,
        total: 0,
        message: 'Provider refused the connection',
      });
    });
    mockApi.ingest.start.mockImplementationOnce(() => new Promise(() => undefined));
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => {
      expect(mockApi.ingest.start).toHaveBeenCalledTimes(2);
    });
    expect(mockApi.ingest.start).toHaveBeenLastCalledWith(
      expect.objectContaining({
        source: 'm3u',
        url: 'https://example.com/p.m3u',
        listName: 'L',
      }),
    );
    expect(screen.queryByRole('dialog', { name: /Progreso de la carga/i })).toBeNull();
    expect(screen.queryByText('Error al cargar la lista')).toBeNull();
    expect(screen.queryByText('¡Lista cargada!')).toBeNull();
    expect(mockApi.config.saveCredentials).not.toHaveBeenCalled();
  });

  it('resubmits held Xtream credentials on retry without reporting success', async () => {
    mockApi.ingest.start.mockResolvedValue({ data: { jobId: 'job-xt' } });
    const { wrapper } = setup();
    render(<IngestPage />, { wrapper });
    fireEvent.click(screen.getByRole('tab', { name: /Xtream Codes API/i }));
    fireEvent.change(document.getElementById('cf-server') as HTMLInputElement, {
      target: { value: 'http://example.com:8080' },
    });
    fireEvent.change(document.getElementById('cf-username') as HTMLInputElement, {
      target: { value: 'user' },
    });
    fireEvent.change(document.getElementById('cf-password') as HTMLInputElement, {
      target: { value: 'secret' },
    });
    fireEvent.change(document.getElementById('cf-listname') as HTMLInputElement, {
      target: { value: 'Home' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Cargar lista/i }));
    await waitFor(() => {
      expect(screen.getByRole('dialog', { name: /Progreso de la carga/i })).toBeTruthy();
    });
    act(() => {
      progressListeners.current[0]?.({
        phase: 'ERROR',
        live: 0,
        movies: 0,
        series: 0,
        radio: 0,
        total: 0,
        message: 'Provider refused the connection',
      });
    });
    mockApi.ingest.start.mockImplementationOnce(() => new Promise(() => undefined));
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => {
      expect(mockApi.ingest.start).toHaveBeenCalledTimes(2);
    });
    expect(mockApi.ingest.start).toHaveBeenLastCalledWith(
      expect.objectContaining({
        source: 'xtream',
        listName: 'Home',
        credentials: {
          server: 'http://example.com:8080',
          username: 'user',
          password: 'secret',
        },
      }),
    );
    expect(screen.queryByText('¡Lista cargada!')).toBeNull();
    expect(screen.queryByText('Error al cargar la lista')).toBeNull();
    expect(mockApi.config.saveCredentials).not.toHaveBeenCalled();
  });

  it('stops progress polling once the phase is CANCELLED', async () => {
    mockApi.ingest.getProgress.mockResolvedValue({
      data: { phase: 'CANCELLED', percent: 12, counts: { live: 1, movies: 0, series: 0, radio: 0, total: 1 } },
    });
    const { wrapper } = setup();
    const { result } = renderHook(() => useIngestProgress('job-poll'), { wrapper });
    await waitFor(() => expect(result.current.data?.phase).toBe('CANCELLED'));
    const calls = mockApi.ingest.getProgress.mock.calls.length;
    await new Promise((resolve) => setTimeout(resolve, 800));
    expect(mockApi.ingest.getProgress.mock.calls.length).toBe(calls);
  });
});
