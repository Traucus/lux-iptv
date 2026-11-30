# Delta: renderer-quality

## MODIFIED Requirements

### Requirement: CSP media-src

The Content-Security-Policy MUST include `media-src 'self' blob:`. It MUST NOT allow loopback origins.

#### Scenario: No loopback media origin

- GIVEN the renderer HTML
- WHEN its policy is read
- THEN `media-src` MUST NOT include `127.0.0.1` or `localhost`

### Requirement: CSP connect-src

The CSP MUST include `connect-src 'self'`. Tightening the other sources of this directive belongs to C05.

#### Scenario: Same-origin request succeeds

- GIVEN the renderer makes a request to its own origin
- WHEN the request is sent
- THEN CSP MUST allow it

### Requirement: Watch Route

`/watch/:type/:id` MUST always mount `PlayerPage` (D-1). No placeholder component exists. Replaces "Player Placeholder Route".

#### Scenario: App mounts PlayerPage

- GIVEN the app is rendered
- WHEN location is `/watch/movie/42`
- THEN `PlayerPage` MUST render
