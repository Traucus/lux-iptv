import React from 'react';
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { IngestPage } from './features/ingest/IngestPage';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { LivePage } from './features/live/LivePage';
import { MoviesPage } from './features/movies/MoviesPage';
import { SeriesPage } from './features/series/SeriesPage';
import { FavoritesPage } from './features/favorites/FavoritesPage';
import { DetailPage } from './features/detail/DetailPage';
import { PersonPage } from './features/person/PersonPage';
import { SeasonPage } from './features/season/SeasonPage';
import { PlayerPage } from './features/player/PlayerPage';
import { IngestProgressHost } from './features/ingest/IngestProgressHost';
import { EpgPage } from './features/epg/EpgPage';
import { AppShell } from './features/shell/AppShell';

/**
 * Application root component.
 *
 * REQ-ROUTER-1: HashRouter (not BrowserRouter) so deep links resolve under
 * the `file://` protocol used by packaged Electron builds.
 *
 * Every screen except the player lives inside the AppShell layout route
 * (fixed sidebar, only the content scrolls):
 *   /                  → DashboardPage (Inicio)
 *   /live              → LivePage (En vivo; `?group=` is the category grid)
 *   /movies            → MoviesPage
 *   /series            → SeriesPage
 *   /favorites         → FavoritesPage
 *   /epg               → EpgPage (Guía)
 *   /ingest            → IngestPage (Ajustes)
 *   /content/:type/:id → DetailPage. Type is movie|series — never inferred from id.
 *   /content/series/:id/temporada/:n → SeasonPage (episodes of one season)
 *   /persona/:id       → PersonPage (TMDB person: photo, name, "En tu lista")
 * Outside the shell, full screen:
 *   /watch/:type/:id   → PlayerPage
 */
function App(): React.ReactElement {
  return (
    <HashRouter>
      <IngestProgressHost />
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/ingest" element={<IngestPage />} />
          <Route path="/live" element={<LivePage />} />
          <Route path="/movies" element={<MoviesPage />} />
          <Route path="/series" element={<SeriesPage />} />
          <Route path="/favorites" element={<FavoritesPage />} />
          <Route path="/epg" element={<EpgPage />} />
          <Route path="/content/:type/:id" element={<DetailPage />} />
          <Route path="/content/series/:id/temporada/:n" element={<SeasonPage />} />
          <Route path="/persona/:id" element={<PersonPage />} />
        </Route>
        <Route path="/watch/:type/:id" element={<PlayerPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </HashRouter>
  );
}

export default App;
