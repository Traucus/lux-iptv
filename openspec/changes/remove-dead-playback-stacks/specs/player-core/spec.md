# Delta: player-core

## ADDED Requirements

### Requirement: One Playback Path

The product MUST contain no alternative playback engine, stream proxy, or proxied playback channel. Playback MUST go through in-process libmpv with the catalog origin URL.

#### Scenario: Watch keeps its behavior

- GIVEN a catalog item with an origin URL
- WHEN `/watch/:type/:id` is opened
- THEN `PlayerPage` MUST request `player:play` as before

#### Scenario: Proxy channel is gone

- GIVEN the app has registered its IPC handlers
- WHEN the registered channels are listed
- THEN `player:getProxiedUrl` MUST NOT be among them
- AND `window.luxAPI.player` MUST NOT expose it

### Requirement: Dropped Frame Counters

Playback quality MUST be judged from libmpv dropped-frame counters, not from Chromium animation frames. Reading those counters is implemented in C11; until then the product does not report playback frame rate.

#### Scenario: No Chromium frame monitor

- GIVEN the player is running
- WHEN playback quality is reported
- THEN it MUST NOT come from Chromium animation frames

## REMOVED Requirements

### Requirement: 55 FPS During Playback

Replaced by "Dropped Frame Counters". Its monitor observed Chromium animation frames, not the video.
