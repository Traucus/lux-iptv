# Delta for tmdb-enrichment

## ADDED Requirements

### Requirement: Enrichment Runs In Main

All TMDB requests, matching, queueing and caching MUST run in main. The renderer MUST NOT call TMDB, MUST NOT receive the API key and MUST NOT store enrichment. `tmdb:getKey` MUST NOT exist. The cache MUST live in `library.db`, keyed by content type and catalog name.

#### Scenario: Key stays in main

- WHEN the renderer inspects `window.luxAPI.tmdb`
- THEN it MUST NOT offer a way to read the key

### Requirement: Match By Title And Year

Main MUST clean the catalog name (quality and codec tags, brackets, quotes, `SxxEyy`, a trailing or parenthesized year) and search `movie` or `tv` in `es-MX`. It MUST accept the first of the top 5 results whose `title` or `original_title` is highly similar to the clean title and whose year, when both are known, differs by at most 1. It MUST NOT use the rating to accept or reject. Without a match it MUST retry once without the year, then store "not found" for 7 days.

#### Scenario: Year in the name

- GIVEN movie "Ad Astra (2019) 4K"
- THEN the search MUST use title "Ad Astra" and year 2019

#### Scenario: Number that is the title

- GIVEN movie "2012"
- THEN the clean title MUST be "2012" and the year MUST be unknown

#### Scenario: Low rating

- GIVEN the only similar result has vote average 3.1 and 4 votes
- THEN it MUST be accepted

#### Scenario: Dissimilar first result

- GIVEN a search for "Sr." whose first result is "Mr. & Mrs. Smith"
- THEN it MUST NOT be accepted

### Requirement: Queue And Failures

The queue MUST deduplicate by content type and name, run at most 4 requests at once, honor `Retry-After` on 429, and serve visible items before the background pass over the rest of the catalog. A network error, 5xx or 429 MUST NOT overwrite a stored result. A 401 MUST stop the queue until the key changes. Spanish overview missing MUST fall back to `es-ES`, then `en-US`.

#### Scenario: Offline

- GIVEN a cached match for a movie
- WHEN a refresh request fails with a network error
- THEN the cached match MUST remain

#### Scenario: Rate limited

- GIVEN TMDB answers 429 with `Retry-After: 3`
- THEN the queue MUST wait at least 3 seconds before the next request

### Requirement: Enriched Catalog Reads

`catalog:list` and `catalog:grouped` MUST return each movie and series with its TMDB status, poster, backdrop, overview, vote average and Spanish genre names when cached, and MUST enqueue the uncached ones with visible priority. A genre filter MUST be available for movies and series.

#### Scenario: Pending items

- GIVEN a grid with 3 uncached movies
- THEN they MUST come back with status pending
- AND a later read after the queue finishes MUST return them enriched

### Requirement: Detail Metadata

`tmdb:details({type,id})` MUST return, for a matched movie or series, backdrop, overview, genres, runtime or episode run time, vote average, year, up to 10 cast members with name, character and photo, and a YouTube trailer key when there is one. `app:openTrailer({key})` MUST open only `https://www.youtube.com/watch?v=<key>` for a key of 11 characters from `[A-Za-z0-9_-]`.

#### Scenario: Invalid trailer key

- WHEN `app:openTrailer` receives "https://evil.example"
- THEN it MUST return an invalid-input error and open nothing

### Requirement: Extended Details And Seasons (v2)

`tmdb:details` MUST also return tagline, vote count, age rating (CL, else US, from `release_dates` or `content_ratings`), directors and writers (movie), creators, networks, status, first and last air year, season list with number, name, poster and episode count (series), production countries, original title and original language, in one request with `append_to_response`. `tmdb:season({seriesId, season})` MUST validate input with Zod, fetch `/tv/{id}/season/{n}` in `es-MX` with `append_to_response=credits` through the same queue, store it 7 days in `library.db` table `tmdb_season_cache`, and return season name, overview, poster, air year, cast and per-episode number, name, still, runtime and overview. Network failures MUST NOT overwrite a stored result. `app:openTrailer` MUST be removed.

#### Scenario: Cached season

- GIVEN season 1 of a series stored 3 days ago
- WHEN `tmdb:season` runs for it
- THEN it MUST NOT call TMDB

### Requirement: Person Credits

Each `TmdbCastMember` MUST include the TMDB person `id`. `tmdb:personTitles({personId})` MUST validate input with Zod, fetch `/person/{id}` with `append_to_response=combined_credits` in `es-MX` through the same queue, store the result for 7 days in `library.db` table `tmdb_person_cache`, and return the catalog movies and series whose matched TMDB id appears among the acting credits. A network error MUST NOT overwrite a stored result; a 401 MUST return an error the screen can show.

#### Scenario: Cached credits

- GIVEN credits for person 2888 stored 2 days ago
- WHEN `tmdb:personTitles` runs for 2888
- THEN it MUST NOT call TMDB

#### Scenario: Crew only

- GIVEN a person credited only as director of a catalog movie
- THEN that movie MUST NOT be returned
