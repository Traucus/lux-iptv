# player-core

Windows product player. Happy path is **in-process libmpv** in one Lux window (D-10, D-14). The gold embed is a **child HWND of the Lux BrowserWindow**. Chromium `hls.js`, mpegts.js, native `<video>`, spawned `mpv.exe`, and Chromium `--wid` to an external player are not the product engine. The former Chromium engines and the stream proxy were removed in C02.

## Requirements

### Requirement: In-Process libmpv Engine

The player MUST play with in-process libmpv in one Lux window using the catalog origin URL plus item headers. It MUST render into a child HWND of the Lux BrowserWindow. It MUST NOT spawn `mpv.exe`, attach via Chromium `--wid` to an external process, or use VLC. Live MUST cache ~20s and reconnect; VOD MUST keep origin quality.

#### Scenario: mkv plays in Lux window

- GIVEN libmpv is loaded and a movie URL ends `.mkv`
- WHEN the user opens that movie
- THEN libmpv MUST play it in the same Lux window on a child HWND

### Requirement: Chromium GPU Off On Windows

On Windows and Linux, Chromium hardware acceleration MUST be disabled by default so the compositor does not cover the libmpv HWND. Decode MUST remain libmpv `hwdec=auto-safe`. `LUX_HW_ACCEL=true` MAY re-enable Chromium GPU.

#### Scenario: Windows disables Chromium GPU by default

- GIVEN Windows, no override
- WHEN the app starts
- THEN `app.disableHardwareAcceleration()` MUST run before `app.ready`

#### Scenario: Origin URL is the happy path

- GIVEN origin URL and `http_headers`
- WHEN playback starts
- THEN libmpv MUST load that origin with those headers
- AND a proxied `127.0.0.1` src MUST NOT be the happy path

### Requirement: One Playback Path

The product MUST contain no alternative playback engine, stream proxy, or proxied playback channel. Playback MUST go through in-process libmpv with the catalog origin URL.

#### Scenario: Proxy channel is gone

- GIVEN the app has registered its IPC handlers
- WHEN the registered channels are listed
- THEN `player:getProxiedUrl` MUST NOT be among them
- AND `window.luxAPI.player` MUST NOT expose it

### Requirement: libmpv Load Failure Diagnosis

If libmpv fails to load, the player MUST show diagnosis UI. It MUST NOT fall back to hls.js, mpegts.js, or native `<video>`.

#### Scenario: Missing libmpv shows diagnosis

- GIVEN libmpv cannot load
- WHEN playback starts
- THEN diagnosis UI MUST show and zero Chromium probe MUST run

### Requirement: Video Surface Follows The Layout

The renderer MUST tell main where the native video surface goes, in physical pixels, through `player:setSurface({x,y,width,height,visible})`. The native layer MUST NOT compute its own insets. The surface MUST be hidden until the first rectangle arrives, MUST follow resize, scale and fullscreen changes, MUST sit between the OSD bands while the OSD is visible and MUST fill the player when the OSD is hidden. It MUST NOT receive mouse or keyboard input.

#### Scenario: Display scale 150 %

- GIVEN a surface area of 1280 by 544 CSS pixels at offset 0,88 and a device pixel ratio of 1.5
- WHEN the renderer reports it
- THEN main MUST receive x 0, y 132, width 1920 and height 816

#### Scenario: OSD hides

- GIVEN playback with the OSD visible
- WHEN the OSD hides
- THEN the surface MUST fill the player

#### Scenario: Something must be seen above the video

- GIVEN a track or aspect list, the resume dialog, an error or a diagnosis is open
- THEN the surface MUST be hidden
- AND it MUST return when that element closes

#### Scenario: Next episode card

- GIVEN the next-episode card is visible
- THEN the surface MUST NOT cover the card

#### Scenario: Leaving the player

- WHEN the player unmounts
- THEN the renderer MUST report the surface as not visible

### Requirement: Track And Aspect Changes Reflect The Engine

The selected audio and subtitle entries MUST come from the track mpv reports as selected, matched by mpv track id. A change that mpv rejects MUST be reported to the person. Aspect options MUST be Original, 16:9, 4:3 and Zoom, applied to mpv with `video-aspect-override` and `panscan`; playback MUST start in Original.

#### Scenario: Audio ids do not start at the list index

- GIVEN audio tracks with ids 1 and 2 and id 2 selected in mpv
- WHEN the audio list opens
- THEN the entry for id 2 MUST be marked

#### Scenario: Zoom

- WHEN the person selects Zoom
- THEN mpv MUST receive `video-aspect-override` `no` and `panscan` `1.0`

#### Scenario: Rejected change

- GIVEN mpv rejects an audio change
- THEN the player MUST show that the audio track could not be changed

### Requirement: External Subtitle Through A Native Dialog

Main MUST open the file dialog, limited to `.srt` and `.ass`, and pass the chosen path to libmpv. The renderer MUST NOT send file paths.

#### Scenario: Path with non-ASCII characters

- GIVEN a subtitle file whose path has accented characters
- WHEN the person picks it
- THEN libmpv MUST load it and it MUST appear in the subtitle list

#### Scenario: Dialog cancelled

- WHEN the person cancels the dialog
- THEN nothing MUST change and no error MUST show

### Requirement: Redacted Playback Log

libmpv MUST NOT print to the console. While something plays, the app MUST append libmpv's messages to `logs/playback.log` in the user data directory and, once the stream has opened, a status line each second. Message text MUST be filtered by allowlist: only numbers and listed diagnostic words may be written, and everything else MUST be hidden, after hiding the account data of the played address and headers. mpv MUST be told to print no tags. Lines that describe the content or a local file (mpv's player information messages, tags, track listings) and very long lines MUST be dropped, and everything after the start of a local path MUST be hidden. Of the played address only the scheme and file kind MAY be written, and of the headers only their names. Messages MUST be on disk before the status is requested. The file MUST be size limited, with at most one previous copy. A log failure MUST NOT affect playback. The app MUST NOT print the played address to its console.

#### Scenario: Message that names the account

- GIVEN a stream address that carries a username and a password
- WHEN libmpv reports an error that quotes that address
- THEN the line written MUST keep the error text
- AND it MUST NOT contain the username, the password or the server name

### Requirement: Readable OSD And Exits

Every OSD button MUST show an icon, a visible text label and a `title`. A disabled button MUST look disabled. Lists MUST be large enough to show several options, and the OSD MUST NOT hide while one is open or while a notice is shown. A move event that repeats the last known pointer position MUST NOT show the OSD. A list whose options disappear MUST close. A button MUST enter and leave exclusive fullscreen; Escape MUST close an open list, or otherwise leave fullscreen. Back MUST leave fullscreen and return to the previous screen, or to the list of that content type when there is none. The top bar MUST show the content title.

#### Scenario: Live skip buttons

- GIVEN live playback
- THEN −10 s and +10 s MUST be disabled

#### Scenario: Exit fullscreen with the mouse

- GIVEN the window is in fullscreen
- WHEN the person activates the fullscreen button
- THEN the window MUST leave fullscreen

#### Scenario: Back on a directly opened movie

- GIVEN the player is the first screen in history
- WHEN Back is activated
- THEN the router MUST navigate to `/movies`

### Requirement: Tracks Fullscreen And OSD

The player MUST use libmpv `track-list`, include subtitle Off, allow `.srt`/`.ass` load, use exclusive fullscreen covering the taskbar (Escape exits), and give every OSD control a `title` tooltip. Live −10s MUST be disabled.

#### Scenario: Audio track and subs

- GIVEN two audio tracks
- WHEN the user selects track 2, THEN audible audio MUST switch
- WHEN the user selects Off, THEN no subtitle MUST show
- WHEN the user loads `.srt`/`.ass`, THEN it MUST be selectable

#### Scenario: Fullscreen and live OSD

- GIVEN playback in the Lux window
- WHEN the user enters fullscreen, THEN it MUST cover the taskbar and Escape MUST exit
- WHEN live OSD appears, THEN −10s MUST be disabled and controls MUST have `title` tooltips

### Requirement: Watch Route Resolves Series To First Episode

`/watch/series/:id` MUST start libmpv playback of the first episode.

#### Scenario: Series resolves first episode

- GIVEN series 7 with episodes 101 then 102
- WHEN `/watch/series/7` opens
- THEN libmpv MUST play episode 101

### Requirement: VideoPlayer Organism

The VideoPlayer MUST host the in-process libmpv surface in the Lux window. It MUST NOT attach hls.js, mpegts.js, or a native `<video>` playback engine.

#### Scenario: VideoPlayer renders fullscreen

- GIVEN VideoPlayer is mounted with a valid catalog item
- WHEN the component renders
- THEN the libmpv surface MUST fill the container

#### Scenario: VideoPlayer cleans up on unmount

- GIVEN VideoPlayer is mounted
- WHEN the component unmounts
- THEN libmpv MUST stop and release the surface

### Requirement: SeekBar Interactive

The SeekBar MUST support pointer drag, D-Pad left/right, and a buffered range. Seek MUST change libmpv playback position.

#### Scenario: Pointer drag seeks

- GIVEN the user clicks at 50% of the SeekBar width
- WHEN they drag to 75% and release
- THEN playback position MUST update to 75% of duration

#### Scenario: D-Pad right seeks forward

- GIVEN the SeekBar is focused
- WHEN D-Pad right is pressed
- THEN playback position MUST advance (e.g., +10s)

#### Scenario: Buffered range displayed

- GIVEN 60% of duration is buffered
- WHEN the SeekBar renders
- THEN the buffered range MUST indicate up to 60%

### Requirement: OSD Auto-Hide

The On-Screen Display (OSD) MUST auto-hide after 4 seconds of user inactivity. Any user interaction (mouse move, key press) MUST reset the timer and show the OSD.

#### Scenario: OSD hides after 4s

- GIVEN the OSD is visible
- WHEN 4 seconds pass with no user interaction
- THEN the OSD MUST fade out / hide

#### Scenario: Mouse movement resets timer

- GIVEN the OSD is visible and 3s have elapsed
- WHEN the mouse moves
- THEN the timer MUST reset to 0 and the OSD MUST remain visible

### Requirement: OSD Controls

The OSD MUST include: progress/seek bar (VOD only), audio track selector, subtitle track selector, play/pause that changes libmpv pause state, and a picture size list (Original, 16:9, 4:3, Zoom).

#### Scenario: Audio track switch

- GIVEN the OSD is visible and the stream has 2 audio tracks
- WHEN the user selects track 2
- THEN the audio MUST switch to track 2

#### Scenario: Aspect ratio toggle

- GIVEN the OSD is visible
- WHEN the user cycles aspect ratio to 4:3
- THEN the video MUST render in 4:3 aspect ratio (letterboxed if needed)

### Requirement: Next Episode Overlay

When playing a series episode, the player MUST show a "Next Episode" overlay when playback reaches 95% of duration. The overlay MUST include a 10-second countdown with a skip button.

#### Scenario: Overlay appears at 95%

- GIVEN a 60-minute episode is playing
- WHEN currentTime reaches 57 minutes (95%)
- THEN the next-episode overlay MUST appear with a 10s countdown

#### Scenario: Countdown expires — auto-advance

- GIVEN the overlay is showing with 10s countdown
- WHEN the countdown reaches 0
- THEN the player MUST navigate to the next episode

#### Scenario: User dismisses overlay

- GIVEN the overlay is showing
- WHEN the user clicks "Dismiss"
- THEN the overlay MUST hide and current episode continues

### Requirement: VOD Resume from IndexedDB

For VOD content (movies, episodes), the player MUST check IndexedDB for a saved playback position on load. If found, it MUST seek to that position and show a "Resume from X?" prompt with a real duration clock (not `0:00`).

#### Scenario: Resume prompt shown

- GIVEN a movie was last watched at 45:00 of a known duration
- WHEN the user opens the movie
- THEN the player MUST show "Resume from 45:00?" and seek to 45:00 on confirm

#### Scenario: No saved position

- GIVEN a movie has no saved position
- WHEN the user opens the movie
- THEN playback MUST start from 00:00

### Requirement: Live TV Mode

For live TV channels, the player MUST operate in live mode: no seek bar, no resume, no next-episode overlay. The SeekBar MUST be hidden or disabled.

#### Scenario: Live channel — no seek

- GIVEN a live channel is playing
- WHEN the OSD appears
- THEN the SeekBar MUST be hidden

#### Scenario: Live channel — no resume

- GIVEN a live channel was previously watched
- WHEN the user opens the channel
- THEN playback MUST start from the live edge (no resume prompt)

### Requirement: onPlay Navigates to /watch

The DetailPage's "Play" button MUST trigger navigation to `/watch/:type/:id` when clicked.

#### Scenario: Play button navigates

- GIVEN the user is on a movie detail page (id=42)
- WHEN they click "Play"
- THEN the router MUST navigate to `/watch/movie/42`

### Requirement: Parental Lock Button Deferred

The parental lock button MUST NOT be mounted in the player UI until F12. No placeholder, no disabled button — completely absent.

#### Scenario: No parental button in foundation

- GIVEN the player UI is rendered
- WHEN the DOM is inspected
- THEN no parental lock button element MUST exist in the DOM

### Requirement: Dropped Frame Counters

Playback quality MUST be judged from libmpv dropped-frame counters, not from Chromium animation frames. Reading those counters is implemented in C11; until then the product does not report playback frame rate.

(Previously: "55 FPS During Playback", measured by a monitor that observed Chromium and not the video.)

#### Scenario: No Chromium frame monitor

- GIVEN the player is running
- WHEN playback quality is reported
- THEN it MUST NOT come from Chromium animation frames

### Requirement: Hero Play Navigates To Movie Watch

Hero Play MUST navigate to `/watch/movie/:id`, not `/content/:id` (FL-04).

#### Scenario: Hero Play to watch movie

- GIVEN hero movie 42
- WHEN Play is activated
- THEN the router MUST navigate to `/watch/movie/42`
