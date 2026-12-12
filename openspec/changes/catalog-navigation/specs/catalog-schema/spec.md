# Delta for catalog-schema

## ADDED Requirements

### Requirement: Provider Date, Year And Quality Columns

`live_channels`, `vod_movies` and `series` MUST have the nullable columns `provider_added_at` (Unix seconds), `title_year` (integer) and `quality` (text), and `derived INTEGER NOT NULL DEFAULT 0`, added atomically by migration `0005`, whose down migration MUST drop only them. Ingest MUST fill `provider_added_at` from Xtream `added` for live and movies and from `last_modified` for series when the value is a positive integer, and MUST leave it NULL otherwise. Ingest MUST compute `title_year` (provider year, else a year from the name) and `quality` (tag in the name) and set `derived = 1`. At startup main MUST compute them for rows with `derived = 0`.

#### Scenario: Xtream movie

- GIVEN a VOD stream with `added` "1733875200"
- WHEN it is persisted
- THEN `provider_added_at` MUST be 1733875200

#### Scenario: Invalid value

- GIVEN `added` is empty or not numeric
- THEN `provider_added_at` MUST be NULL

#### Scenario: Existing rows after upgrade

- GIVEN rows imported before migration `0005`
- WHEN the app starts
- THEN their `title_year` and `quality` MUST be computed and `derived` MUST be 1

### Requirement: Migrated Schema Visible To Ingest

After applying migrations at startup, main MUST write the catalog database to disk before any ingest can start, so the ingest thread, which reads the file, sees the new columns.

#### Scenario: First refresh after upgrade

- GIVEN the app started with migration `0005` pending
- WHEN the person refreshes the list
- THEN ingest MUST insert rows with `provider_added_at` without a schema error

### Requirement: Library Database

Favorites and the TMDB cache MUST live in `library.db`, owned only by main and never opened by ingest. Main MUST create its tables if missing, MUST write it to disk within 5 seconds of a change and on quit, and catalog refreshes MUST NOT alter it.

#### Scenario: Refresh keeps favorites

- GIVEN a favorite movie
- WHEN the list is refreshed
- THEN the favorite MUST still exist

### Requirement: Favorites Table

`library.db` MUST have `favorites(content_type TEXT, name TEXT, added_at INTEGER, PRIMARY KEY(content_type, name))`. `favorites:list`, `favorites:toggle` and `favorites:has` MUST validate input with Zod and resolve each favorite to the current catalog row by type and name; a favorite with no current row MUST be returned as unavailable, not dropped.

#### Scenario: Toggle twice

- GIVEN no favorite for movie "Ad Astra"
- WHEN `favorites:toggle` runs twice for it
- THEN it MUST end with no favorite

#### Scenario: Invalid input

- WHEN `favorites:toggle` receives an unknown content type
- THEN it MUST return an invalid-input error and change nothing
