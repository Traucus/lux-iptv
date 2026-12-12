-- Down migration 0005: drops only provider_added_at, title_year, quality,
-- search_name and derived. Every other column MUST remain.

BEGIN;

ALTER TABLE live_channels DROP COLUMN provider_added_at;
ALTER TABLE live_channels DROP COLUMN title_year;
ALTER TABLE live_channels DROP COLUMN quality;
ALTER TABLE live_channels DROP COLUMN search_name;
ALTER TABLE live_channels DROP COLUMN derived;

ALTER TABLE vod_movies DROP COLUMN provider_added_at;
ALTER TABLE vod_movies DROP COLUMN title_year;
ALTER TABLE vod_movies DROP COLUMN quality;
ALTER TABLE vod_movies DROP COLUMN search_name;
ALTER TABLE vod_movies DROP COLUMN derived;

ALTER TABLE series DROP COLUMN provider_added_at;
ALTER TABLE series DROP COLUMN title_year;
ALTER TABLE series DROP COLUMN quality;
ALTER TABLE series DROP COLUMN search_name;
ALTER TABLE series DROP COLUMN derived;

COMMIT;
