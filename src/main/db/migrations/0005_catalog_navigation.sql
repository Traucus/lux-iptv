-- Migration 0005: provider date, title year, quality, search name and derived
-- flag (C14a).
--
-- provider_added_at: Xtream `added` (live, movies) or `last_modified` (series),
--                    Unix seconds; NULL for M3U or invalid values.
-- title_year:        provider year, else a year written in the name.
-- quality:           quality tag written in the name (4K, FHD, HD, HQ, SD, LQ).
-- search_name:       lower-case, accent-free name for searching.
-- derived:           1 once title_year, quality and search_name were computed.
--                    Rows imported before this migration start at 0 and main
--                    fills them at startup.
--
-- Wrapped in a single BEGIN/COMMIT so any ALTER failure rolls back the batch.

BEGIN;

ALTER TABLE live_channels ADD COLUMN provider_added_at INTEGER;
ALTER TABLE live_channels ADD COLUMN title_year INTEGER;
ALTER TABLE live_channels ADD COLUMN quality TEXT;
ALTER TABLE live_channels ADD COLUMN search_name TEXT;
ALTER TABLE live_channels ADD COLUMN derived INTEGER NOT NULL DEFAULT 0;

ALTER TABLE vod_movies ADD COLUMN provider_added_at INTEGER;
ALTER TABLE vod_movies ADD COLUMN title_year INTEGER;
ALTER TABLE vod_movies ADD COLUMN quality TEXT;
ALTER TABLE vod_movies ADD COLUMN search_name TEXT;
ALTER TABLE vod_movies ADD COLUMN derived INTEGER NOT NULL DEFAULT 0;

ALTER TABLE series ADD COLUMN provider_added_at INTEGER;
ALTER TABLE series ADD COLUMN title_year INTEGER;
ALTER TABLE series ADD COLUMN quality TEXT;
ALTER TABLE series ADD COLUMN search_name TEXT;
ALTER TABLE series ADD COLUMN derived INTEGER NOT NULL DEFAULT 0;

COMMIT;
