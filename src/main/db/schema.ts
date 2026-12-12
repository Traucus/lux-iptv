import { sqliteTable, integer, text, uniqueIndex, index } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';

/** Migration 0005: provider date, title year, quality tag, search name and derived flag. */
function navigationColumns() {
  return {
    providerAddedAt: integer('provider_added_at'),
    titleYear: integer('title_year'),
    quality: text('quality'),
    searchName: text('search_name'),
    derived: integer('derived').notNull().default(0),
  };
}

// ─── live_channels ────────────────────────────────────────────────────────────
export const liveChannels = sqliteTable(
  'live_channels',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    xtreamId: integer('xtream_id'),
    name: text('name').notNull(),
    url: text('url').notNull().unique(),
    groupTitle: text('group_title'),
    tvgId: text('tvg_id'),
    tvgLogo: text('tvg_logo'),
    streamType: text('stream_type').notNull().default('live'),
    httpHeaders: text('http_headers', { mode: 'json' })
      .$type<Record<string, string>>()
      .notNull()
      .default({}),
    mediaFormat: text('media_format', { enum: ['hls', 'mp4', 'dash', 'ts', 'unknown'] })
      .notNull()
      .default('unknown'),
    containerExtension: text('container_extension').notNull().default(''),
    directSource: text('direct_source').notNull().default(''),
    addedAt: integer('added_at').notNull(),
    ...navigationColumns(),
  },
  (t) => ({
    byXtreamId: uniqueIndex('live_xtream_id_uq')
      .on(t.xtreamId)
      .where(sql`${t.xtreamId} IS NOT NULL`),
    byName: index('live_name_idx').on(t.name),
    byGroup: index('live_group_idx').on(t.groupTitle),
  }),
);

// ─── vod_movies ───────────────────────────────────────────────────────────────
export const vodMovies = sqliteTable(
  'vod_movies',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    xtreamId: integer('xtream_id'),
    name: text('name').notNull(),
    url: text('url').notNull().unique(),
    groupTitle: text('group_title'),
    cover: text('cover'),
    streamType: text('stream_type').notNull().default('movie'),
    httpHeaders: text('http_headers', { mode: 'json' })
      .$type<Record<string, string>>()
      .notNull()
      .default({}),
    mediaFormat: text('media_format', { enum: ['hls', 'mp4', 'dash', 'ts', 'unknown'] })
      .notNull()
      .default('unknown'),
    containerExtension: text('container_extension').notNull().default(''),
    directSource: text('direct_source').notNull().default(''),
    year: integer('year'),
    addedAt: integer('added_at').notNull(),
    ...navigationColumns(),
  },
  (t) => ({
    byXtreamId: uniqueIndex('vod_xtream_id_uq')
      .on(t.xtreamId)
      .where(sql`${t.xtreamId} IS NOT NULL`),
    byName: index('vod_name_idx').on(t.name),
    byGroup: index('vod_group_idx').on(t.groupTitle),
  }),
);

// ─── series ───────────────────────────────────────────────────────────────────
export const series = sqliteTable(
  'series',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    xtreamId: integer('xtream_id'),
    name: text('name').notNull(),
    url: text('url').notNull().unique(),
    groupTitle: text('group_title'),
    cover: text('cover'),
    streamType: text('stream_type').notNull().default('series'),
    httpHeaders: text('http_headers', { mode: 'json' })
      .$type<Record<string, string>>()
      .notNull()
      .default({}),
    mediaFormat: text('media_format', { enum: ['hls', 'mp4', 'dash', 'ts', 'unknown'] })
      .notNull()
      .default('unknown'),
    containerExtension: text('container_extension').notNull().default(''),
    directSource: text('direct_source').notNull().default(''),
    year: integer('year'),
    addedAt: integer('added_at').notNull(),
    ...navigationColumns(),
  },
  (t) => ({
    byXtreamId: uniqueIndex('series_xtream_id_uq')
      .on(t.xtreamId)
      .where(sql`${t.xtreamId} IS NOT NULL`),
    byName: index('series_name_idx').on(t.name),
    byGroup: index('series_group_idx').on(t.groupTitle),
  }),
);

// ─── episodes ─────────────────────────────────────────────────────────────────
export const episodes = sqliteTable(
  'episodes',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    seriesId: integer('series_id')
      .notNull()
      .references(() => series.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    url: text('url').notNull().unique(),
    season: integer('season').notNull(),
    episode: integer('episode').notNull(),
    cover: text('cover'),
    httpHeaders: text('http_headers', { mode: 'json' })
      .$type<Record<string, string>>()
      .notNull()
      .default({}),
    mediaFormat: text('media_format', { enum: ['hls', 'mp4', 'dash', 'ts', 'unknown'] })
      .notNull()
      .default('unknown'),
    containerExtension: text('container_extension').notNull().default(''),
    directSource: text('direct_source').notNull().default(''),
    addedAt: integer('added_at').notNull(),
  },
  (t) => ({
    bySeries: index('episodes_series_idx').on(t.seriesId),
    bySeasonEpisode: index('episodes_season_episode_idx').on(t.seriesId, t.season, t.episode),
  }),
);

// ─── schema_version ───────────────────────────────────────────────────────────
export const schemaVersion = sqliteTable('schema_version', {
  version: integer('version').primaryKey(),
  appliedAt: integer('applied_at').notNull(),
});
