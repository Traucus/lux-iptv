# Delta for desktop-shell

## ADDED Requirements

### Requirement: Smoke Test Covers Player Controls

`--smoke-test` MUST also drive the product's player engine against the packaged libmpv with null video and audio output: open a generated audio file, add a second audio track and a subtitle file whose name has non-ASCII characters, change the audio track, turn the subtitle off and on, and apply every aspect option. It MUST read the result back from mpv. Generated files MUST stay in the smoke data directory.

It MUST also request a stream from a local server that rejects it, with made-up credentials, and confirm that the redacted playback log reports the HTTP status and contains neither the credentials nor the server address.

It MUST also play a live panel address from a local server that never answers `.ts` and serves media at `.m3u8`, on a session that has not played before, and confirm that the HLS fallback opens within 20 s.

#### Scenario: A change is not applied

- GIVEN mpv does not report the requested track as selected
- WHEN the smoke test runs
- THEN the `player-controls` check MUST fail and name the step
