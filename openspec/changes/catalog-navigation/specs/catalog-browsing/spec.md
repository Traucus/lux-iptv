# Delta for catalog-browsing

## ADDED Requirements

### Requirement: App Shell With Fixed Sidebar

Every screen except the player MUST render inside one shell whose sidebar stays visible while the content scrolls. Only the content area MAY scroll. The sidebar MUST list, in Spanish and in this order: Inicio, En vivo, Películas, Series, Favoritos, Guía, Ajustes. Series MUST NOT use a star icon.

#### Scenario: Scrolling a long section

- GIVEN the Películas screen with more categories than fit on screen
- WHEN the person scrolls to the bottom
- THEN the sidebar MUST remain visible at the same position

#### Scenario: Detail page

- GIVEN the person opens a movie or series detail
- THEN the sidebar MUST be visible
- AND choosing a section MUST navigate to it

#### Scenario: Player

- GIVEN playback is open
- THEN the sidebar MUST NOT be rendered

### Requirement: Uniform Horizontal Rows

Every horizontal row of cards in the app MUST scroll with arrow buttons shown when the pointer is over the row edge, and MUST NOT show a scrollbar. An arrow MUST be hidden when there is nothing more in its direction.

#### Scenario: Home row

- GIVEN the Inicio screen with a row wider than the screen
- THEN no horizontal scrollbar MUST be visible
- AND the right arrow MUST scroll the row

### Requirement: Recently Added Order

"Agregadas recientemente" MUST order by the provider's added date, newest first, and, for rows without that date, by import order, newest first. It MUST NOT order by name.

#### Scenario: Xtream movies

- GIVEN movie A added by the provider on 2026-12-10 and movie B on 2025-01-01
- WHEN the recent movies row loads
- THEN A MUST come before B

#### Scenario: M3U without dates

- GIVEN rows without provider date
- THEN the later-imported row MUST come first

### Requirement: Home Featured Banner

The Inicio banner MUST rotate among the 5 most recently added movies and series that have an image, every 8 seconds, MUST pause while the pointer is over it, and MUST offer one indicator per item to jump to it. Play and More Info MUST act on the item shown. With no candidate it MUST show the empty state with the action to add a source.

#### Scenario: Rotation

- GIVEN 5 candidates
- WHEN 8 seconds pass without the pointer over the banner
- THEN the next candidate MUST be shown

#### Scenario: Mixed types

- GIVEN the newest item is a series
- WHEN the person chooses More Info
- THEN the series detail MUST open

### Requirement: Section Toolbar

En vivo, Películas and Series MUST offer a search box, a sort selector (Agregadas recientemente, A–Z, Año), a year filter, a quality filter and a text list of categories; Películas and Series MUST also offer a genre filter, which MUST say when part of the section has no TMDB data yet. With no search, filter or category chosen, the section MUST show rows by category. Otherwise it MUST show a grid of matching items from the whole section, loaded in pages of 60 from main as the person reaches the end.

#### Scenario: Search

- GIVEN a section with 9000 movies
- WHEN the person types "matrix"
- THEN the grid MUST show every movie whose name contains "matrix", ignoring case
- AND the query MUST run in main, not over the items already loaded

#### Scenario: Category list

- GIVEN the Series screen
- WHEN the person chooses "SERIES ANIME" in the category list
- THEN the grid MUST show only that category

#### Scenario: Year and quality

- GIVEN a movie named "Ad Astra (2019) 4K" without provider year
- THEN it MUST match year 2019 and quality 4K

#### Scenario: Clearing

- WHEN the person clears search, filters and category
- THEN the rows by category MUST return

### Requirement: Grouped Channel Qualities

Within a live category, entries whose names differ only by a quality tag or an `op2`/`op3` suffix MUST be shown as one card that lists the available qualities. Choosing the card MUST play the best one (4K, FHD, HD, HQ, SD, LQ in that order); choosing a quality MUST play that entry. An entry whose name does not match MUST stay as its own card.

#### Scenario: Four qualities

- GIVEN "AR | AMERICA TV *FHD", "AR | AMERICA TV *HD", "AR | AMERICA TV *HQ" and "AR | AMERICA TV *LQ" in one category
- THEN one card "AR | AMERICA TV" MUST be shown with FHD, HD, HQ and LQ
- AND choosing the card MUST play the FHD entry

### Requirement: Favorites

The person MUST be able to add and remove a movie, series or channel from favorites in its detail or card, and MUST find them in the Favoritos screen grouped by type. Favorites MUST persist across restarts and list refreshes, keyed by content type and name until stable identity exists (C07).

#### Scenario: Toggle

- GIVEN a movie that is not a favorite
- WHEN the person chooses "Agregar a favoritos"
- THEN the button MUST read "En favoritos"
- AND the movie MUST appear in Favoritos

#### Scenario: Refresh

- GIVEN a favorite movie
- WHEN the list is refreshed and the movie gets a new id
- THEN it MUST still appear in Favoritos and open its current entry

### Requirement: Rich Detail Page

The movie and series detail MUST request `tmdb:details` on open and show, when available, a large backdrop, overview, genres, runtime, rating, year, a cast row with photos and a trailer button, plus the TMDB attribution. Without TMDB data it MUST show the provider data and a single notice.

#### Scenario: Matched movie

- GIVEN a movie matched in TMDB with cast and trailer
- WHEN the detail opens
- THEN the cast row and the trailer button MUST be visible

### Requirement: Spanish Interface

All text outside the player MUST be in Spanish. The detail page MUST NOT repeat the group or the missing-metadata notice.

#### Scenario: Detail without TMDB data

- GIVEN a movie without enrichment
- THEN the notice MUST appear once, in Spanish

### Requirement: Full-Screen Detail Backdrop

The detail page MUST show its backdrop across the whole visible content area, fixed while the content scrolls and fading to dark at the bottom. A dark veil MUST cover only the area behind the header text. Sections below the header MUST use translucent, blurred panels. The detail backdrop MUST use the TMDB `original` size.

#### Scenario: Long series page

- GIVEN a series detail with backdrop
- WHEN the person scrolls to the cast
- THEN the backdrop MUST still be visible behind the panels

### Requirement: Detail Section Order

A movie detail MUST show, in order: header, "Más como esta", cast, attribution. A series detail MUST show, in order: header, episodes, "Series parecidas", cast, attribution. An empty related row MUST NOT be rendered.

#### Scenario: Series order

- GIVEN a series with related titles and cast
- THEN the episodes row MUST come before "Series parecidas", and that row before the cast

### Requirement: Episode Row

Episodes MUST be shown per season in one horizontal row with arrows, as 16:9 cards with image, episode number and clean title. The clean title MUST drop the series name, an `SxxEyy` or `NxNN` code and leftover separators, and MUST fall back to "Capítulo N" when nothing remains. On open, the row MUST show the season and episode where the person left off.

#### Scenario: Provider name with series and code

- GIVEN the episode name "Avatar: La leyenda de Aang - S01E01 - El muchacho en el iceberg" of series "Avatar: La leyenda de Aang"
- THEN the card title MUST be "El muchacho en el iceberg"

#### Scenario: Name with only the code

- GIVEN the episode name "Avatar: La leyenda de Aang - S01E05" for episode 5
- THEN the card title MUST be "Capítulo 5"

### Requirement: Continue Button

The series play button MUST read the saved playback positions. With the most recently watched episode below 90 %, it MUST read "Continuar T{s} E{e}" and open that episode. At 90 % or more, it MUST read "Siguiente: T{s} E{e}" and open the next episode, including the first one of the next season. With nothing watched, it MUST read "Reproducir T{s} E{e}" for the first episode. Episode cards MUST show a progress bar, and a watched mark from 90 %. A movie with a saved position below 90 % MUST label its button "Continuar". The first episode means the lowest season numbered 1 or more; season 0 (specials) is used only when it is the only one. A position with unknown duration counts as below 90 %.

#### Scenario: Finished last episode of a season

- GIVEN episode 20 of season 1 watched at 95 % and season 2 exists
- THEN the button MUST read "Siguiente: T2 E1"

#### Scenario: Half-watched episode

- GIVEN episode 3 of season 1 watched at 40 %
- THEN the button MUST read "Continuar T1 E3"

### Requirement: Related Titles

`catalog:related({type, id, limit})` MUST validate input with Zod and return up to `limit` (default 20, max 40) titles of the same type that share at least one TMDB genre with the given title, excluding the title itself and with series deduplicated, ordered by more shared genres first and then most recently added. When the title has no TMDB genres, it MUST return titles from the same provider category, most recently added first.

#### Scenario: Shared genres

- GIVEN movie A with genres Acción and Drama, movie B with Acción and Drama, and movie C with Acción
- WHEN `catalog:related` runs for A
- THEN B MUST come before C and A MUST NOT be returned

#### Scenario: Without genres

- GIVEN a movie without TMDB data in category "Estrenos"
- THEN the related titles MUST come from "Estrenos"

### Requirement: Full-Height Detail Header (v2)

The movie and series header MUST fill the visible height of the content area on open, with a poster about 300 px tall. A movie header MUST show the tagline, year, runtime, age rating, vote average with vote count, genres and overview; a series header MUST show the year range, status, season and episode counts, age rating, vote average with vote count, genres and overview. The age rating MUST be Chile's when TMDB has it, else the United States'. Missing values MUST be omitted. Under the poster it MUST show "En progreso — T{s} · E{e}" or "Vista" when applicable.

#### Scenario: Movie without Chilean rating

- GIVEN TMDB release dates with a US certification "R" and no CL entry
- THEN the header MUST show "R"

### Requirement: Detail Information Panel (v2)

Below the header, a panel MUST show for movies: direction, writing, release date, country, original title and original language; for series: creators, network, status, country, original title and original language; followed by "Reparto y equipo" (cast, then directors or creators). This data MUST come from the same `tmdb:details` request; stored details lacking these fields MUST be refetched once.

### Requirement: Detail Section Order (v2)

This replaces "Detail Section Order". A movie detail MUST show, in order: header, information panel, "Títulos similares". A series detail MUST show: header, seasons row (or the episode row when it has a single season), information panel, "Títulos similares". Related cards MUST be smaller than the main poster.

### Requirement: Seasons Row And Season Page

A series with more than one season MUST show a row of season posters (TMDB season poster, else the series poster) labeled "Temporada N", "N capítulos", and a ✓ when all are watched or the unwatched count; season 0 MUST come last. Choosing a season MUST open `/content/series/:id/temporada/:n` inside the app shell, with a compact header (season poster, link to the series, season name, year, episode and watched counts, season overview, a play or continue button for that season, mark season watched, and links to the other seasons), a grid of all its episodes (image, name, "Capítulo N", runtime or minutes left, progress, watched mark and a mark-watched control) and the season cast. Episode names, stills, runtimes and overviews MUST come from `tmdb:season` matched by episode number; a generic TMDB name ("Episodio N", "Episode N") or a missing episode MUST fall back to the clean provider title.

#### Scenario: Generic TMDB episode name

- GIVEN TMDB names episode 3 "Episodio 3" and the provider names it "Serie - S01E03 - El regreso"
- THEN the card MUST read "El regreso"

### Requirement: Mark As Watched

Movies, episodes, seasons and series MUST have a control to mark them watched or unwatched. Marking a season or series MUST mark all its episodes. Unmarking MUST also clear the saved position. A watched mark MUST count as 100 % for the continue button, watched marks and counts. Marks MUST be stored with the playback positions under the same `${type}:${id}` key.

#### Scenario: Mark season watched

- GIVEN season 1 with 20 episodes and none watched
- WHEN the person marks season 1 as watched
- THEN the series button MUST read "Siguiente: T2 E1" when season 2 exists

### Requirement: In-App Trailer

The trailer button MUST open the YouTube embed (`https://www.youtube-nocookie.com/embed/<key>`) in an in-app dialog closed by ✕, a click outside the video, or Esc while focus is outside the video (a cross-origin iframe swallows keys), and MUST NOT open an external browser. The dialog MUST close when the route changes. The content security policy MUST allow only that origin in `frame-src`. If embedding proves unreliable in the Windows test, the trailer button MUST be removed. A trailer that fails to play, as reported by the embed's player error event, MUST show a message in the dialog.

### Requirement: Person Screen

Each cast member in a detail MUST link to `/persona/:id`, inside the app shell, showing the photo, the name and an "En tu lista" grid with the catalog movies and series where that person acts. Without a TMDB key, or after a 401, the screen MUST say so instead of the grid.

#### Scenario: Actor in two catalog titles

- GIVEN an actor credited in two enriched catalog movies
- WHEN the person opens that actor
- THEN both movies MUST appear in "En tu lista"
