# Delta for desktop-shell

## MODIFIED Requirements

### Requirement: Preload Script Path

The Electron main process MUST load the preload script from `src/preload/index.ts` (compiled to `dist/preload/index.js`). The preload MUST be registered via `webPreferences.preload` in BrowserWindow creation.

(Previously: Preload path was misconfigured or missing.)

#### Scenario: Window created with correct preload

- GIVEN the app starts in production mode
- WHEN BrowserWindow is created
- THEN `webPreferences.preload` MUST resolve to the compiled preload at `dist/preload/index.js`

#### Scenario: Preload exposes window.luxAPI

- GIVEN the renderer page loads
- WHEN `window.luxAPI` is accessed
- THEN it MUST be a defined object with IPC channel methods

### Requirement: Renderer Loading

In development mode, the renderer MUST load from `http://localhost:5173`. In production, it MUST load from `dist/renderer/index.html` via `file://` protocol.

(Previously: Renderer load path was inconsistent between dev and prod.)

#### Scenario: Dev mode loads Vite dev server

- GIVEN `NODE_ENV=development`
- WHEN the window loads
- THEN the URL MUST be `http://localhost:5173`

#### Scenario: Prod mode loads local file

- GIVEN `NODE_ENV=production`
- WHEN the window loads
- THEN the URL MUST be `file://{path}/dist/renderer/index.html`

### Requirement: IPC Handler Registration

All IPC handlers MUST be registered at startup: ingest (`start`, `refresh`, `cancel`, `getProgress`), catalog (`list`, `getById`, `groups`, `grouped`), config (`saveCredentials`, `hasSource`, `sourceSummary`), tmdb (`setKey`, `hasKey`, `getKey`, `clearKey`), `enrichment:getStatus`, `epg:nowNext`, and the player channels.

(Previously: the list named `ingest:m3u`, `tmdb:search` and `enrichment:auto`, which never existed.)

#### Scenario: All IPC channels respond

- GIVEN the app has started
- WHEN `ingest:start`, `catalog:list`, `enrichment:getStatus`, `player:getSource` are invoked
- THEN each MUST return a response (not throw "no handler" error)

#### Scenario: Missing handler throws

- GIVEN the app has started
- WHEN an unregistered channel like `player:nonExistent` is invoked
- THEN it MUST throw or return an error indicating the channel is not registered

### Requirement: Hardware Acceleration Configuration

Chromium HW accel MUST be off by default on Linux and Windows unless `LUX_HW_ACCEL=true`, applied before `app.ready` (T-03). Decode is libmpv `hwdec=auto-safe`, not Chromium. macOS may keep Chromium GPU on.

(Previously: Linux GPU env switch restated.)

#### Scenario: Linux disables HW accel by default

- GIVEN Linux, no override
- WHEN the app starts
- THEN `app.disableHardwareAcceleration()` MUST run before `app.ready`

#### Scenario: Windows disables HW accel by default

- GIVEN Windows, no override
- WHEN the app starts
- THEN `app.disableHardwareAcceleration()` MUST run before `app.ready`

#### Scenario: Override enables HW accel on Linux

- GIVEN Linux and `LUX_HW_ACCEL=true`
- WHEN the app starts
- THEN HW accel MUST stay on

### Requirement: Player IPC Channels

Player preload MUST expose `getSource`, `play`, `reportError`, and `reportProgress`. `getSource` MUST return format and live/VOD metadata only, not a playback URL. Product playback MUST use libmpv origin play. There is no stream proxy and no proxied playback channel.

(Previously: `getProxiedUrl` existed, first as the required playback URL and later as an optional proxy path. C02 removed it.)

#### Scenario: getSource returns format metadata

- GIVEN a live HLS id
- WHEN `getSource(id)` is called
- THEN it MUST return format and live/VOD metadata, not a media `src`

#### Scenario: reportError logs error

- GIVEN a player error
- WHEN `reportError({code, message})` is called
- THEN main MUST log it

#### Scenario: Playback uses the origin URL

- GIVEN a catalog id
- WHEN playback starts
- THEN libmpv MUST use the origin URL
- AND `window.luxAPI.player.getProxiedUrl` MUST NOT exist
### Requirement: getNextEpisode IPC Handler

The system MUST register a `player:getNextEpisode` IPC handler that, given a current episode ID, returns the next episode's metadata (or null if none exists).

(Previously: No next-episode IPC handler existed.)

#### Scenario: Next episode exists

- GIVEN series with episodes S01E01, S01E02
- WHEN `getNextEpisode(S01E01)` is called
- THEN it MUST return S01E02 metadata

#### Scenario: No next episode

- GIVEN the last episode in a series
- WHEN `getNextEpisode(lastEpisode)` is called
- THEN it MUST return null
### Requirement: Preload Remains Sandboxed CommonJS

Player IPC on `window.luxAPI.player` MUST be exposed from the sandboxed preload compiled as CommonJS.

#### Scenario: luxAPI.player is defined

- GIVEN the renderer loads with sandbox and contextIsolation
- WHEN `window.luxAPI.player` is accessed
- THEN it MUST be a defined object with callable player IPC methods

### Requirement: Smoke Test Mode

When started with `--smoke-test`, the app MUST run its self checks instead of its normal startup, write a JSON report and exit. The exit code MUST be 0 only if every check passed. It MUST use a temporary data directory and MUST NOT read or write the user's data.

The checks MUST cover: the database in the main process, the same database from a worker thread, the ingest worker loading, the native addon, libmpv loaded from `LUX_LIBMPV_DIR`, mpv initialized with `vo=null` and `ao=null`, and `window.luxAPI` exposed to the packaged renderer in a sandboxed window.

#### Scenario: All checks pass

- GIVEN a packaged app with its resources
- WHEN it runs with `--smoke-test --smoke-report=<file>`
- THEN the report MUST list every check as passed
- AND the exit code MUST be 0

#### Scenario: One check fails

- GIVEN a check that throws
- WHEN the smoke test runs
- THEN the remaining checks MUST still run
- AND the report MUST name the failed check and its error
- AND the exit code MUST be 1

#### Scenario: A check hangs

- GIVEN a check that is waiting and never finishes
- WHEN its time limit passes
- THEN it MUST be reported as failed and the app MUST exit

The checks MUST also drive the product's player engine against the packaged libmpv with null video and audio output: open a generated audio file, add a second audio track and a subtitle file whose name has non-ASCII characters, change the audio track, turn the subtitle off and on, and apply every aspect option, reading each result back from mpv. Generated files MUST stay in the smoke data directory.

The checks MUST also request a stream from a local server that rejects it, with made-up credentials, and confirm that the redacted playback log reports the HTTP status and contains neither the credentials nor the server address.

A native call that blocks the main process cannot be interrupted from inside the app; the caller of the smoke test MUST set its own time limit.

#### Scenario: libmpv from another folder

- GIVEN libmpv is loaded from a folder other than `LUX_LIBMPV_DIR`
- WHEN the smoke test runs
- THEN the libmpv check MUST fail

### Requirement: No Bridge Mock in the Product

`src/renderer/index.html` MUST NOT define `window.luxAPI`. Browser tests MUST install their own mock.

#### Scenario: Product HTML has no mock

- GIVEN the renderer HTML
- WHEN it is read
- THEN it MUST NOT assign `window.luxAPI`

### Requirement: libmpv Player IPC

Main MUST expose player IPC to load, control, and diagnose in-process libmpv, with the Lux `BrowserWindow`. Diagnosis MUST report libmpv load failure, not missing `mpv.exe`.

#### Scenario: Play IPC loads origin in-process

- GIVEN a catalog id with an origin URL
- WHEN the renderer requests play
- THEN main MUST load that URL in-process in the Lux window

#### Scenario: Load failure IPC

- GIVEN libmpv cannot load
- WHEN play is requested
- THEN IPC MUST return a load-failure diagnosis
- AND MUST NOT start hls.js or spawn `mpv.exe`

