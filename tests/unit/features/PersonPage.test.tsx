// @vitest-environment happy-dom
/**
 * Person screen (/persona/:id): photo, name and "En tu lista" with the
 * catalog titles; empty, error, invalid id and TMDB key states in Spanish.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react';

vi.mock('react-tv-space-navigation', async () => (await import('./render-screen')).spatialNavigationMock);
vi.mock('../../../src/renderer/lib/api', async () => {
  const { mockApi } = await import('./mock-lux-api');
  return { createLuxAPI: () => mockApi };
});

import { PersonPage } from '../../../src/renderer/features/person/PersonPage';
import { sectionForPath } from '../../../src/renderer/features/shell/navigation';
import { item, mockApi, resetMockApi } from './mock-lux-api';
import { renderScreen } from './render-screen';

function renderPerson(path = '/persona/2888') {
  return renderScreen(React.createElement(PersonPage), { path, routePath: '/persona/:id' });
}

beforeEach(() => {
  vi.clearAllMocks();
  resetMockApi();
});

describe('PersonPage', () => {
  it('shows photo, name and both catalog titles in "En tu lista"', async () => {
    mockApi.tmdb.personTitles.mockResolvedValue({
      data: {
        personId: 2888,
        name: 'Will Smith',
        profileUrl: 'https://image.tmdb.org/t/p/w185/will.jpg',
        items: [
          item({ id: 1, name: 'Enemigo público' }),
          item({ id: 2, name: 'Soy leyenda' }),
          item({ id: 9, name: 'El príncipe del rap', contentType: 'series' }),
        ],
      },
    });
    renderPerson();

    expect(await screen.findByRole('heading', { name: 'Will Smith' })).toBeTruthy();
    expect(mockApi.tmdb.personTitles).toHaveBeenCalledWith({ personId: 2888 });
    expect(document.querySelector('img[data-role="person-photo"]')?.getAttribute('src')).toContain('will.jpg');
    expect(screen.getByRole('heading', { name: 'En tu lista' })).toBeTruthy();
    expect(screen.getByLabelText(/Película Enemigo público/)).toBeTruthy();
    expect(screen.getByLabelText(/Película Soy leyenda/)).toBeTruthy();

    fireEvent.click(screen.getByLabelText(/Película Soy leyenda/));
    expect(screen.getByTestId('location').textContent).toBe('/content/movie/2');
  });

  it('opens a series from the grid', async () => {
    mockApi.tmdb.personTitles.mockResolvedValue({
      data: { personId: 2888, name: 'Will Smith', profileUrl: null, items: [item({ id: 9, name: 'Bel-Air', contentType: 'series' })] },
    });
    renderPerson();
    const card = await screen.findByLabelText(/Bel-Air/);
    fireEvent.click(card);
    expect(screen.getByTestId('location').textContent).toBe('/content/series/9');
  });

  it('says there are no titles in the list', async () => {
    mockApi.tmdb.personTitles.mockResolvedValue({
      data: { personId: 2888, name: 'Will Smith', profileUrl: null, items: [] },
    });
    renderPerson();
    expect(await screen.findByText('No hay títulos de esta persona en tu lista')).toBeTruthy();
  });

  it('without a TMDB key points to Ajustes and does not ask main', async () => {
    mockApi.tmdb.hasKey.mockResolvedValue({ data: false });
    renderPerson();
    expect(await screen.findByText(/necesitas una clave de TMDB/)).toBeTruthy();
    expect(mockApi.tmdb.personTitles).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Ir a Ajustes' }));
    expect(screen.getByTestId('location').textContent).toBe('/ingest');
  });

  it('after a 401 says the key was rejected', async () => {
    mockApi.tmdb.personTitles.mockResolvedValue({
      error: { code: 'AUTH_FAILED', message: 'rejected', details: { reason: 'key_rejected' } },
    });
    renderPerson();
    expect(await screen.findByText('TMDB rechazó tu clave. Revísala en Ajustes.')).toBeTruthy();
  });

  it('AUTH_FAILED with no_key says a key is needed', async () => {
    mockApi.tmdb.personTitles.mockResolvedValue({
      error: { code: 'AUTH_FAILED', message: 'no key', details: { reason: 'no_key' } },
    });
    renderPerson();
    expect(await screen.findByText(/necesitas una clave de TMDB/)).toBeTruthy();
  });

  it.each([
    ['NOT_FOUND', 'TMDB no tiene datos de esta persona.'],
    ['NETWORK', 'No se pudo conectar con TMDB. Revisa tu conexión e inténtalo de nuevo.'],
    ['INTERNAL', 'No se pudo cargar esta persona: boom'],
  ])('shows a Spanish error for %s', async (code, text) => {
    mockApi.tmdb.personTitles.mockResolvedValue({ error: { code, message: 'boom' } });
    renderPerson();
    await waitFor(() => expect(screen.getByTestId('person-error').textContent).toBe(text));
  });

  it('rejects an invalid id without asking main', async () => {
    renderPerson('/persona/abc');
    expect(screen.getByText('El identificador de la persona no es válido.')).toBeTruthy();
    expect(mockApi.tmdb.personTitles).not.toHaveBeenCalled();
  });

  it('Volver goes home without a previous entry', async () => {
    renderPerson();
    fireEvent.click(screen.getByRole('button', { name: /Volver/ }));
    expect(screen.getByTestId('location').textContent).toBe('/');
  });

  it('lights no sidebar section', () => {
    expect(sectionForPath('/persona/2888')).toBeNull();
  });
});
