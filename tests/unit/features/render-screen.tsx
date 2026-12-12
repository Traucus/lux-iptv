import React from 'react';
import { render, type RenderResult } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';

export function LocationProbe(): React.ReactElement {
  const location = useLocation();
  return <div data-testid="location">{`${location.pathname}${location.search}`}</div>;
}

/**
 * Renders a screen under a fresh QueryClient and a MemoryRouter at `path`.
 * `routePath` lets the screen read route params (e.g. /content/:type/:id).
 */
export function renderScreen(
  ui: React.ReactElement,
  { path = '/', routePath }: { path?: string; routePath?: string } = {},
): RenderResult & { client: QueryClient } {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { retry: false } },
  });
  const content = routePath ? (
    <Routes>
      <Route path={routePath} element={ui} />
      <Route path="*" element={null} />
    </Routes>
  ) : (
    ui
  );
  const result = render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        {content}
        <LocationProbe />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { ...result, client };
}

/**
 * happy-dom loads an iframe's page over the network; the trailer dialog
 * renders a YouTube iframe, so tests turn that off. No-op outside happy-dom.
 */
export function disableIframeLoading(): void {
  // happy-dom still logs "Iframe page loading is disabled": expected, no request is made.
  const happy = (window as unknown as { happyDOM?: { settings: { disableIframePageLoading: boolean } } }).happyDOM;
  if (happy) happy.settings.disableIframePageLoading = true;
}

export const spatialNavigationMock = {
  SpatialNavigationFocusableView: ({
    children,
    onSelect,
    viewProps: _viewProps,
    ...rest
  }: {
    children: React.ReactNode;
    onSelect?: () => void;
    viewProps?: unknown;
  }) => React.createElement('div', { ...rest, role: 'button', onClick: onSelect }, children),
  SpatialNavigationRoot: ({ children }: { children: React.ReactNode }) =>
    React.createElement(React.Fragment, null, children),
  SpatialNavigationNode: ({ children }: { children: React.ReactNode }) =>
    React.createElement(React.Fragment, null, children),
  SpatialNavigationView: ({ children }: { children: React.ReactNode }) =>
    React.createElement(React.Fragment, null, children),
};
