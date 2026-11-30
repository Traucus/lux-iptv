# Delta: desktop-shell

## MODIFIED Requirements

### Requirement: IPC Handler Registration

The requirement now lists the channels that exist. It previously named `ingest:m3u`, `tmdb:search` and `enrichment:auto`, which never existed. The full text lives in `openspec/specs/desktop-shell/spec.md`.

#### Scenario: All IPC channels respond

- GIVEN the app has started
- WHEN `ingest:start`, `catalog:list`, `enrichment:getStatus`, `player:getSource` are invoked
- THEN each MUST return a response (not throw "no handler" error)

### Requirement: Player IPC Channels

Player preload MUST expose `getSource`, `play`, `reportError`, and `reportProgress`. `getSource` MUST return format and live/VOD metadata only, not a playback URL. There is no stream proxy and no proxied playback channel.

#### Scenario: Playback uses the origin URL

- GIVEN a catalog id
- WHEN playback starts
- THEN libmpv MUST use the origin URL
- AND `window.luxAPI.player.getProxiedUrl` MUST NOT exist
