# CHECKLIST — remaining only

Reconciliation **2026-09-14** against `feat/lux-iptv-player-mpv` (`242a36e`). Lessons: Engram #711.

Freeze 2026-08-30 had **50** items. Closed work is **out of this file**. This list is **what still blocks Lux Desktop (F1–F7)**.

**9 remaining Windows items.** Screens 9 · flows 12 unchanged.

## F2 — player (3)

| ID | Class | Item | Evidence |
| --- | --- | --- | --- |
| FA-17 | PARCIAL | The renderer places the video window (`player:setSurface`, physical pixels): between the OSD bands while the OSD shows, full player when hidden, out of the way for lists and dialogs. Lists open over the whole player. First Windows test (2026-11-30, before C04) failed: audio, subtitle and picture size could not be changed. Windows must prove clicks, mouse over the video, fullscreen and display scales. | C04; `use-video-surface.ts`; `SetSurface` in `native/lux-libmpv/src/addon.cc` |
| FA-18 | PARCIAL | `player:play` loads catalog origin URL (no `.m3u8`→`.ts` rewrite) plus live HLS reconnect. Windows must prove libmpv does not curl-abort. | `242a36e`; `src/main/ipc/handlers/player.ts` |
| FA-03 | PARCIAL | Main opens a native `.srt`/`.ass` dialog and passes the path to libmpv `sub-add` (`File.path` no longer exists since Electron 32). The packaged smoke test loads a subtitle with a non-ASCII name through the engine; Windows must prove the dialog with a non-ASCII path. | C04; `player:pickSubtitle`; `src/main/smoke/player-controls.ts` |

## F3 — vault / refresh (0)

Refresh on Home/Live/Movies/Series and host-only vault shipped. Not backlog.

## F4 — TMDB (2)

| ID | Class | Item | Evidence |
| --- | --- | --- | --- |
| PA-06 | PARCIAL | Movies/Series rows merge IndexedDB enrichment and enqueue TMDB work. Windows/runtime must prove posters appear after a saved key. | `useEnrichedPosters.ts`; `EnrichmentHost.tsx` |
| FA-08 | PARCIAL | S2 requires a TMDB key and Home prompts when missing. Play is not blocked. EnrichmentHost starts the TMDB worker from the saved key via `tmdb.getKey()` and `startEnrichment`. Windows must prove posters appear after a saved key. | `TmdbKeyOnboarding.tsx`; `EnrichmentHost.tsx` |

## F5 — VOD flows (1)

| ID | Class | Item | Evidence |
| --- | --- | --- | --- |
| FA-09 | PARCIAL | Continue Watching loads `episode:` positions via `catalog:getById` and opens `/watch/episode/:id`. Windows must prove resume rows appear after watching an episode. | `useDashboardData.ts`; `catalog:getById` episode |

See-all (`?group=`), resume duration, next-episode navigate, Hero Play → `/watch` are done. Not backlog.

## F6 — EPG (2)

| ID | Class | Item | Evidence |
| --- | --- | --- | --- |
| FA-11 | PARCIAL | S9 `/epg` now/next list plays live. Full channels×time grid is not required for the minimum. Windows must prove titles and zap. | `EpgPage.tsx`; route `/epg` |
| FA-12 | PARCIAL | Live/Home cards show current programme from `epg:nowNext`. Windows must prove Xtream short EPG fills titles. | `use-epg-now-next.ts`; `LivePage.tsx` |

## F7 — installer (1)

| ID | Class | Item | Evidence |
| --- | --- | --- | --- |
| FA-13 | PARCIAL | electron-builder extraResources copies `vendor/libmpv` + `lux-libmpv.node`. Packaged `LUX_LIBMPV_DIR` is `resources/libmpv`. GPU still off unless `LUX_HW_ACCEL=true`. Windows must run NSIS with those files present. | `package.json` `build.extraResources`; `src/main/entry.cjs` |

## Not this train

| ID | Item |
| --- | --- |
| FA-14 | Android ExoPlayer (F8) |
| FA-15 | Samsung Tizen (F9) |
| FA-16 | LG webOS (F10) |
| F11–F14 | Profiles, parental, search, license |
| AJ-03 | Archive `openspec/changes/lux-iptv-mvp/` (historical naming) |
| AJ-04 | Archive superseded `openspec/changes/lux-iptv-player/` |

## Totals

| Class | Count |
| --- | --- |
| ROTO | 0 |
| PARCIAL | 9 |
| FALTA | 0 |
| **Windows remaining** | **9** |

## Consistency

| Axis | Value |
| --- | --- |
| Screens | 9 |
| Flows | 12 |
| Checklist remaining (Windows) | 9 |
| Windows develop | F1–F7 |
| Platforms | F8–F10 |
| Backlog | F11–F14 |
