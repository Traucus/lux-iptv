# Delta for player-core

## ADDED Requirements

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
