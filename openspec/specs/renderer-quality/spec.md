# Delta for renderer-quality

## MODIFIED Requirements

### Requirement: HashRouter for Electron

The React application MUST use `HashRouter` instead of `BrowserRouter`. This ensures routing works on `file://` protocol in production Electron builds.

(Previously: BrowserRouter was used, which fails on `file://`.)

#### Scenario: Direct navigation to deep route

- GIVEN the app is running in production (file:// protocol)
- WHEN the user navigates to `/watch/movie/123`
- THEN the URL MUST be `file://...#/watch/movie/123` and the route MUST render correctly

#### Scenario: Page refresh preserves route

- GIVEN the user is on `#/watch/movie/123`
- WHEN the page is refreshed
- THEN the same route MUST render (not a 404)

### Requirement: CSP media-src

The Content-Security-Policy MUST include `media-src 'self' blob:` to allow local and blob URL media playback. It MUST NOT allow loopback origins: there is no stream proxy.

(Previously: loopback origins were allowed for the stream proxy, removed in C02.)

#### Scenario: Video plays from blob URL

- GIVEN a video element with `src="blob:..."`
- WHEN the video attempts to load
- THEN the browser MUST NOT block it (CSP allows blob: for media-src)

#### Scenario: No loopback media origin

- GIVEN the renderer HTML
- WHEN its policy is read
- THEN `media-src` MUST NOT include `127.0.0.1` or `localhost`

### Requirement: CSP connect-src

The CSP MUST include `connect-src 'self'`. Tightening the other sources of this directive belongs to C05.

(Previously: connect-src was missing or too restrictive.)

#### Scenario: Same-origin request succeeds

- GIVEN the renderer makes a request to its own origin
- WHEN the request is sent
- THEN CSP MUST allow it (connect-src 'self')

### Requirement: CSP worker-src

The CSP MUST include `worker-src 'self' blob:` to allow Web Workers and service workers.

(Previously: worker-src was missing, blocking ingestion workers.)

#### Scenario: Ingestion worker loads

- GIVEN the ingestion pipeline creates a Web Worker from a blob URL
- WHEN the worker initializes
- THEN CSP MUST allow it (worker-src 'self' blob:)

### Requirement: Dead Sidebar Buttons Hidden

Sidebar MUST show Home, Live, Movies, Series, and Settings (vault, D-2). Buttons for features not yet implemented (Parental Control, EPG, Search, Favorites) MUST be hidden until their phases.

(Previously: Settings was hidden; that contradicted D-2.)

#### Scenario: Settings is vault

- GIVEN the app is running
- WHEN the sidebar renders
- THEN Settings MUST be visible and route to `/ingest`

#### Scenario: Unimplemented buttons stay hidden

- GIVEN Parental, EPG, Search, and Favorites are not in F1–F5
- WHEN the sidebar renders
- THEN those items MUST NOT be visible

#### Scenario: Implemented buttons remain visible

- GIVEN Live TV, Movies, Series are implemented
- WHEN the sidebar renders
- THEN those navigation items MUST be visible and functional

### Requirement: Watch Route

`/watch/:type/:id` MUST always mount `PlayerPage` (D-1). No placeholder component exists.

(Previously: type/id placeholder, removed from the repository in C02.)

#### Scenario: App mounts PlayerPage

- GIVEN the app is rendered
- WHEN location is `/watch/movie/42`
- THEN `PlayerPage` MUST render and `PlayerPlaceholder` MUST NOT

#### Scenario: Invalid type parameter

- GIVEN the /watch route exists
- WHEN location is `/watch/invalid/42`
- THEN it MUST 404 or redirect
