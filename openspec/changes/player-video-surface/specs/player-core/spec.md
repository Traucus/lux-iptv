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

### Requirement: Playback End Reaches The App

The native session MUST keep the last `end-file` that follows a successful open, and `play` and `stop` MUST clear it. `player:getStatus` MUST report `ended` as `null`, `'eof'` or `'error'`, and `stalled` as `true` when the content is open, not paused by the person, and `paused-for-cache` or `core-idle` has stayed active for 15 s.

#### Scenario: Live playlist disappears

- GIVEN a live channel that opened
- WHEN mpv reports `end-file` with reason 0
- THEN `player:getStatus` MUST report `ended: 'eof'`

#### Scenario: Stop is not an end

- GIVEN content that opened
- WHEN the person leaves the player
- THEN no `ended` value MUST be reported for the next playback

### Requirement: Live Reconnect And Clear Errors

For live content, `ended` or `stalled` MUST start a reconnect: up to 3 new `player:play` calls for the same channel, the first at once (after 2 s if the channel had recovered less than 30 s before) and the next after 4 and 8 s, while "Reconectando… (intento N de 3)" is shown. A recovery MUST reset the count. After 3 failures the player MUST show "Se perdió la señal del canal" with Reintentar and Volver. A failed open of any content MUST be tried again up to 3 times with the same waits and the same "Reconectando…" screen, which has Volver; only after those fail MUST it show "No se pudo abrir. Puede que el canal o el video no esté disponible en el proveedor" with Reintentar and Volver. A missing library MUST NOT be retried. Technical engine text MUST NOT be shown.

### Requirement: Read-Ahead Buffer

On desktop, a movie or episode MUST read ahead up to 120 s or 300 MiB, whichever comes first, and live content up to 20 s or 150 MiB. Both limits MUST be set on every play, so that one content's limits do not carry to the next. The values MUST live in one per-platform table.

#### Scenario: Live after a movie

- GIVEN a movie played with the 300 MiB limit
- WHEN a live channel opens
- THEN the live limits MUST apply

### Requirement: Movie And Episode Recovery

For a movie or episode, `'error'`, `stalled`, or an `'eof'` reached more than 60 s before the known end MUST reopen it by itself, up to 3 times (at once, then after 4 and 8 s), and seek to the last known position. A cut within 30 s of a recovery MUST continue that count instead of starting a new one. After 3 failures the player MUST show "Se cortó la reproducción" with Reintentar and Volver. Any other `'eof'` MUST leave the player unless the next-episode card is running. The saved resume position MUST NOT be written while the content is ended, recovering, within 2.5 s after a reopen, while the resume question is open, or while it reports no position or duration. A series route MUST look up the position of the episode it plays. Only one set of attempts MUST run at a time. The resume question MUST NOT be shown until the content has opened.

#### Scenario: Provider rejects an episode once

- GIVEN an episode that ends with an error right after opening
- THEN it MUST be opened again without any action from the person

#### Scenario: Cut in the middle of a movie

- GIVEN a movie of 90 minutes cut at minute 40, whether mpv reports `'error'` or `'eof'`
- THEN it MUST reopen at minute 40
- AND the saved resume position MUST still be minute 40 if every reopen fails

#### Scenario: Movie that fails every time

- GIVEN a movie that opens and fails again within seconds
- THEN after 3 reopens no more MUST start by themselves

#### Scenario: Three failed reconnects

- GIVEN a live channel that ended
- WHEN three reconnects fail
- THEN the player MUST show "Se perdió la señal del canal" with Reintentar and Volver
- AND it MUST NOT try again by itself

#### Scenario: Paused by the person

- GIVEN live content paused by the person for a minute
- THEN no reconnect MUST start

### Requirement: Channel Switching From The Player

For live content the OSD MUST offer previous channel, next channel and a Channels panel. Previous and next, and the Up and Down keys, MUST move through the current channel's category in `catalog:list` order and wrap around, replacing the history entry. The panel MUST list the category's channels with a category selector from `catalog:groups`; choosing a category MUST NOT stop playback and choosing a channel MUST play it. While the panel is open, the video surface MUST shrink to the free area beside it.

#### Scenario: Next on the last channel

- GIVEN the last channel of its category
- WHEN next channel is activated
- THEN the first channel of that category MUST play
- AND Back MUST return to the screen before the player

#### Scenario: Browse another category

- GIVEN the Channels panel is open
- WHEN the person selects another category
- THEN the panel MUST list that category's channels
- AND the current channel MUST keep playing

### Requirement: Remembered Track Language

Choosing an audio or subtitle track with a language MUST store that language, and choosing no subtitles MUST store that choice. `player:play` MUST pass the stored values so that mpv opens with `alang`, `slang` or `sid=no`. Content without that language MUST play with mpv's own choice.

#### Scenario: Spanish audio remembered

- GIVEN the person chose Spanish audio in a previous video
- WHEN another video with Spanish and English audio opens
- THEN the Spanish track MUST be selected

### Requirement: Live Stream Format

For a live address whose path ends in `/live/<user>/<password>/<id>.ts` or `.m3u8`, `player:play` MUST try both formats, one after the other, until one opens. With the choice `auto`, MPEG-TS goes first unless the caller says HLS worked last for that channel. With `ts` or `hls`, that format goes first and the other remains the fallback. The MPEG-TS attempt MUST give up after 10 s without opening, and a load given up MUST NOT start playing later. The stored address MUST NOT change. Other addresses, movies and episodes MUST open as stored. A newer `player:play` or a `player:stop` MUST cancel the pending fallback. The result MUST report the format that opened.

The renderer MUST store the choice and, in `auto`, the format that worked per channel; a stored HLS result MUST expire after 24 h. A playback that was cut MUST NOT change format by itself unless the reopen fails. A reopen asked from the format choice that fails MUST be treated as a cut of that channel and reconnect, unless the person already left it.

#### Scenario: Provider without MPEG-TS

- GIVEN a live channel whose `.ts` address is rejected
- WHEN it is played with `auto`
- THEN the `.m3u8` address MUST be opened
- AND the result MUST report `hls`

#### Scenario: Leaving while the first attempt is pending

- GIVEN the MPEG-TS attempt has not finished
- WHEN the person leaves the player
- THEN no HLS attempt MUST start

#### Scenario: Address of another shape

- GIVEN a live channel stored as `https://host/channel.m3u8`
- THEN only that address MUST be opened

### Requirement: Playback Info

An Info button MUST show download speed, buffered seconds, resolution, video codec, hardware decoding, dropped frames and the stream format, refreshed every second through `player:getStats`. For live content it MUST also offer the format choice (Automático, MPEG-TS, HLS); changing it MUST reopen the channel. It MUST NOT show addresses or account data.

#### Scenario: Info open

- GIVEN content is playing
- WHEN Info is activated
- THEN the values MUST come from mpv properties and refresh every second
