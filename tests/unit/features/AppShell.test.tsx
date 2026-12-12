// @vitest-environment happy-dom
/**
 * AppShell scroll: a new screen starts at the top of the content area; a
 * query-string change (filters, search) keeps the position.
 */
import { describe, it, expect, vi } from 'vitest';
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';

vi.mock('react-tv-space-navigation', async () => (await import('./render-screen')).spatialNavigationMock);

import { AppShell } from '../../../src/renderer/features/shell/AppShell';

function Nav(): React.ReactElement {
  const navigate = useNavigate();
  return React.createElement(
    'div',
    null,
    React.createElement('button', { onClick: () => navigate('/movies?year=2019') }, 'filtrar'),
    React.createElement('button', { onClick: () => navigate('/series') }, 'series'),
  );
}

describe('AppShell scroll', () => {
  it('resets the content scroll on a new path but not on a query change', () => {
    render(
      React.createElement(
        MemoryRouter,
        { initialEntries: ['/movies'] },
        React.createElement(
          Routes,
          null,
          React.createElement(
            Route,
            { element: React.createElement(AppShell) },
            React.createElement(Route, { path: '/movies', element: React.createElement(Nav) }),
            React.createElement(Route, { path: '/series', element: React.createElement(Nav) }),
          ),
        ),
      ),
    );
    const content = screen.getByTestId('app-shell-content');
    content.scrollTop = 500;
    fireEvent.click(screen.getByRole('button', { name: 'filtrar' }));
    expect(content.scrollTop).toBe(500);
    fireEvent.click(screen.getByRole('button', { name: 'series' }));
    expect(content.scrollTop).toBe(0);
  });
});
