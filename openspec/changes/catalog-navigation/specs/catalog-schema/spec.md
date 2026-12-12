# Delta for catalog-schema

## ADDED Requirements

### Requirement: Provider Added Date

`live_channels`, `vod_movies` and `series` MUST have a nullable integer column `provider_added_at` (Unix seconds). Ingest MUST fill it from Xtream `added` for live and movies and from `last_modified` for series when the value is a positive integer, and MUST leave it NULL otherwise. Migration `0005` MUST add it atomically and its down migration MUST drop only it.

#### Scenario: Xtream movie

- GIVEN a VOD stream with `added` "1733875200"
- WHEN it is persisted
- THEN `provider_added_at` MUST be 1733875200

#### Scenario: Invalid value

- GIVEN `added` is empty or not numeric
- THEN `provider_added_at` MUST be NULL

### Requirement: Favorites Table

A table `favorites(content_type TEXT, name TEXT, added_at INTEGER, PRIMARY KEY(content_type, name))` MUST exist, created by migration `0005`. Catalog refreshes MUST NOT delete its rows. `favorites:list`, `favorites:toggle` and `favorites:has` MUST validate input with Zod and resolve each favorite to the current catalog row by type and name; a favorite with no current row MUST be returned as unavailable, not dropped.

#### Scenario: Toggle twice

- GIVEN no favorite for movie "Ad Astra"
- WHEN `favorites:toggle` runs twice for it
- THEN it MUST end with no favorite

#### Scenario: Invalid input

- WHEN `favorites:toggle` receives an unknown content type
- THEN it MUST return an invalid-input error and change nothing
