// @vitest-environment happy-dom
/**
 * IngestPage and the app-level overlay mounted together: which one presents an attempt.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter, Routes, Route, useNavigate, type NavigateFunction } from 'react-router-dom';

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

const progressListeners = vi.hoisted(() => new Set<(progress: Record<string, unknown>) => void>());

const mockApi = vi.hoisted(() => ({
  ingest: {
    start: vi.fn(),
    refresh: vi.fn(),
    cancel: vi.fn(),
    getProgress: vi.fn(),
    onProgress: (cb: (progress: Record<string, unknown>) => void) => {
      progressListeners.add(cb);
      return () => {
        progressListeners.delete(cb);
      };
    },
  },
  catalog: { list: vi.fn(), getById: vi.fn() },
  tmdb: { setKey: vi.fn(), hasKey: vi.fn(), clearKey: vi.fn() },
  config: {
    saveCredentials: vi.fn(),
    sourceSummary: vi.fn(),
    hasSource: vi.fn(),
  },
}));

vi.mock('../../../src/renderer/lib/api', () => ({
  createLuxAPI: () => mockApi,
}));

import { IngestPage } from '../../../src/renderer/features/ingest/IngestPage';
import { IngestProgressHost } from '../../../src/renderer/features/ingest/IngestProgressHost';

let goTo: NavigateFunction;

function NavProbe(): null {
  goTo = useNavigate();
  return null;
}

function renderApp(path: string): void {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[path]}>
        <NavProbe />
        <Routes>
          <Route path="/ingest" element={<IngestPage />} />
          <Route path="*" element={<p>other screen</p>} />
        </Routes>
        <IngestProgressHost />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

function emit(jobId: string, phase: string, message?: string): void {
  act(() => {
    for (const listener of [...progressListeners]) {
      listener({ jobId, phase, live: 0, movies: 0, series: 0, radio: 0, total: 1, ...(message ? { message } : {}) });
    }
  });
}

function visit(path: string): void {
  act(() => {
    goTo(path);
  });
}

function submitSource(): void {
  fireEvent.change(document.getElementById('cf-url') as HTMLInputElement, {
    target: { value: 'https://example.com/p.m3u' },
  });
  fireEvent.change(document.getElementById('cf-listname') as HTMLInputElement, { target: { value: 'L' } });
  fireEvent.click(screen.getByRole('button', { name: /Cargar lista/i }));
}

const dialogs = () => screen.queryAllByRole('dialog', { name: /progreso de la carga/i });

async function startOwnAttempt(): Promise<void> {
  mockApi.ingest.start.mockResolvedValue({ data: { jobId: 'own' } });
  renderApp('/ingest');
  submitSource();
  await waitFor(() => expect(dialogs()).toHaveLength(1));
}

beforeEach(() => {
  progressListeners.clear();
  vi.clearAllMocks();
  mockApi.ingest.cancel.mockResolvedValue({ data: undefined });
  mockApi.ingest.getProgress.mockResolvedValue({ error: { code: 'NOT_FOUND', message: 'none' } });
  mockApi.config.sourceSummary.mockResolvedValue({ data: { configured: false } });
  mockApi.config.hasSource.mockResolvedValue({ data: { configured: false } });
  mockApi.config.saveCredentials.mockResolvedValue({ data: { ok: true } });
  mockApi.tmdb.hasKey.mockResolvedValue({ data: false });
});

describe('attempt started outside the ingest page', () => {
  it('stays visible and cancellable on the ingest page', () => {
    renderApp('/movies');
    emit('refresh', 'FETCH');
    visit('/ingest');
    expect(dialogs()).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(mockApi.ingest.cancel).toHaveBeenCalledWith({ jobId: 'refresh' });
  });

  it('shows its failure on the ingest page until it is closed', () => {
    renderApp('/ingest');
    emit('refresh', 'ERROR', 'Provider unreachable');
    expect(screen.getByText('Provider unreachable')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    visit('/movies');
    expect(dialogs()).toHaveLength(0);
  });

  it('never saves the form or replaces the rejected attempt shown by the page', async () => {
    mockApi.ingest.start.mockResolvedValue({ error: { code: 'INGEST_IN_PROGRESS', message: 'busy' } });
    renderApp('/ingest');
    submitSource();
    await waitFor(() => expect(screen.getByText(/INGEST_IN_PROGRESS/)).toBeTruthy());

    emit('refresh', 'FETCH');
    emit('refresh', 'DONE');

    expect(screen.getByText('Error al cargar la lista')).toBeTruthy();
    expect(dialogs()).toHaveLength(1);
    expect(mockApi.config.saveCredentials).not.toHaveBeenCalled();
  });

  it('keeps its failure for later while the page shows another one', async () => {
    mockApi.ingest.start.mockResolvedValue({ error: { code: 'INGEST_IN_PROGRESS', message: 'busy' } });
    renderApp('/ingest');
    submitSource();
    await waitFor(() => expect(screen.getByText(/INGEST_IN_PROGRESS/)).toBeTruthy());

    emit('refresh', 'ERROR', 'Provider unreachable');
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));

    expect(dialogs()).toHaveLength(1);
    expect(screen.getByText('Provider unreachable')).toBeTruthy();
  });
});

describe('attempt started by the ingest page', () => {
  it('shows a single dialog while running', async () => {
    await startOwnAttempt();
    emit('own', 'FETCH');
    expect(dialogs()).toHaveLength(1);
  });

  it('completes on the page and saves the submitted source', async () => {
    await startOwnAttempt();
    emit('own', 'DONE');
    expect(screen.getByText('¡Lista cargada!')).toBeTruthy();
    expect(mockApi.config.saveCredentials).toHaveBeenCalledWith(
      expect.objectContaining({ url: 'https://example.com/p.m3u', listName: 'L' }),
    );
  });

  it('does not come back after a failure handled on the page', async () => {
    await startOwnAttempt();
    emit('own', 'ERROR', 'Provider unreachable');
    expect(screen.getByText('Provider unreachable')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy();
    expect(dialogs()).toHaveLength(1);
    visit('/movies');
    expect(dialogs()).toHaveLength(0);
  });

  it('does not come back after a cancellation handled on the page', async () => {
    await startOwnAttempt();
    emit('own', 'CANCELLED');
    visit('/movies');
    expect(dialogs()).toHaveLength(0);
  });

  it('follows the user when still running', async () => {
    await startOwnAttempt();
    emit('own', 'FETCH');
    visit('/movies');
    expect(dialogs()).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeTruthy();
  });
});
