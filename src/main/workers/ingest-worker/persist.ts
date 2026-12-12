import { classify } from '../../services/classifier.js';
import type { M3UEntry, M3UEntryHttpHints } from '../../services/m3u-client.js';
import type { SqlJsCompatDb } from '../../db/sqljs-adapter.js';
import { deriveColumns } from '../../ipc/handlers/catalog/derive.js';
import { isIngestAborted } from './abort.js';
import { emitProgress } from './messages.js';
import type { IngestCounts } from './types.js';

/**
 * Maps M3U `HttpHints` (`userAgent/referer/cookie/headers`) into the canonical
 * wire-format header map (`User-Agent/Referer/Cookie/<custom>`). Returns `{}`
 * when no hints are present so the JSON column stays compact.
 */
function m3uHttpToWire(http: M3UEntryHttpHints | null): Record<string, string> {
  if (!http) return {};
  const out: Record<string, string> = { ...(http.headers ?? {}) };
  if (http.userAgent) out['User-Agent'] = http.userAgent;
  if (http.referer) out['Referer'] = http.referer;
  if (http.cookie) out['Cookie'] = http.cookie;
  return out;
}

/** Columns every catalog table shares since migration 0005. */
const NAV_INSERT_COLUMNS = 'provider_added_at, title_year, quality, search_name, derived';
const NAV_INSERT_VALUES = '@providerAddedAt, @titleYear, @quality, @searchName, 1';
const NAV_UPDATE = `
      provider_added_at = excluded.provider_added_at,
      title_year = excluded.title_year,
      quality = excluded.quality,
      search_name = excluded.search_name,
      derived = 1`;

/**
 * Processes M3U entries: classifies and persists to SQLite.
 * Exported for testing.
 */
export function processM3UEntries(db: SqlJsCompatDb, entries: M3UEntry[]): IngestCounts {
  const counts: IngestCounts = { live: 0, movies: 0, series: 0, radio: 0, total: 0 };
  const now = Date.now();

  const insertLive = db.prepare(`
    INSERT INTO live_channels (xtream_id, name, url, group_title, tvg_id, tvg_logo, stream_type, http_headers, media_format, container_extension, direct_source, added_at, ${NAV_INSERT_COLUMNS})
    VALUES (@xtreamId, @name, @url, @groupTitle, @tvgId, @tvgLogo, @streamType, @httpHeaders, @mediaFormat, @containerExtension, @directSource, @addedAt, ${NAV_INSERT_VALUES})
    ON CONFLICT(url) DO UPDATE SET
      name = excluded.name,
      group_title = excluded.group_title,
      tvg_id = excluded.tvg_id,
      tvg_logo = excluded.tvg_logo,
      stream_type = excluded.stream_type,
      http_headers = excluded.http_headers,
      media_format = excluded.media_format,
      container_extension = excluded.container_extension,
      direct_source = excluded.direct_source,${NAV_UPDATE}
  `);

  const insertMovie = db.prepare(`
    INSERT INTO vod_movies (xtream_id, name, url, group_title, cover, stream_type, year, http_headers, media_format, container_extension, direct_source, added_at, ${NAV_INSERT_COLUMNS})
    VALUES (@xtreamId, @name, @url, @groupTitle, @cover, @streamType, @year, @httpHeaders, @mediaFormat, @containerExtension, @directSource, @addedAt, ${NAV_INSERT_VALUES})
    ON CONFLICT(url) DO UPDATE SET
      name = excluded.name,
      group_title = excluded.group_title,
      cover = excluded.cover,
      stream_type = excluded.stream_type,
      year = excluded.year,
      http_headers = excluded.http_headers,
      media_format = excluded.media_format,
      container_extension = excluded.container_extension,
      direct_source = excluded.direct_source,${NAV_UPDATE}
  `);

  const insertSeries = db.prepare(`
    INSERT INTO series (xtream_id, name, url, group_title, cover, stream_type, year, http_headers, media_format, container_extension, direct_source, added_at, ${NAV_INSERT_COLUMNS})
    VALUES (@xtreamId, @name, @url, @groupTitle, @cover, @streamType, @year, @httpHeaders, @mediaFormat, @containerExtension, @directSource, @addedAt, ${NAV_INSERT_VALUES})
    ON CONFLICT(url) DO UPDATE SET
      name = excluded.name,
      group_title = excluded.group_title,
      cover = excluded.cover,
      year = excluded.year,
      http_headers = excluded.http_headers,
      media_format = excluded.media_format,
      container_extension = excluded.container_extension,
      direct_source = excluded.direct_source,${NAV_UPDATE}
  `);

  for (const entry of entries) {
    // Defensive: skip entries with no name — Xtream APIs sometimes return
    // null/empty names which would violate NOT NULL DB constraints.
    if (!entry.name || entry.name.trim().length === 0) continue;
    if (!entry.url || entry.url.trim().length === 0) continue;

    const contentType = classify({
      url: entry.url,
      name: entry.name,
      groupTitle: entry.groupTitle,
      tvgId: entry.tvgId,
    });

    const providerYear = entry.providerYear ?? null;
    const { titleYear, quality, searchName } = deriveColumns(entry.name, providerYear);
    // Shared named parameters; each statement reads only the ones it names.
    const params = {
      xtreamId: null,
      name: entry.name,
      url: entry.url,
      groupTitle: entry.groupTitle,
      tvgId: entry.tvgId,
      tvgLogo: entry.tvgLogo,
      cover: entry.tvgLogo,
      year: providerYear,
      // Flatten M3U HttpHints into the canonical header-name → value map.
      httpHeaders: JSON.stringify(m3uHttpToWire(entry.http)),
      mediaFormat: entry.mediaFormat ?? 'unknown',
      containerExtension: entry.containerExtension ?? '',
      directSource: entry.directSource ?? '',
      addedAt: now,
      providerAddedAt: entry.providerAddedAt ?? null,
      titleYear,
      quality,
      searchName,
    };

    switch (contentType) {
      case 'live':
        insertLive.run({ ...params, streamType: 'live' });
        counts.live++;
        break;
      case 'movie':
        insertMovie.run({ ...params, streamType: 'movie' });
        counts.movies++;
        break;
      case 'series':
        // For series, we insert the series entry (episodes would need separate handling)
        insertSeries.run({ ...params, streamType: 'series' });
        counts.series++;
        break;
      case 'radio':
        insertLive.run({ ...params, streamType: 'radio' });
        counts.radio++;
        break;
    }
    counts.total++;
  }

  return counts;
}

export function persistBatches(db: SqlJsCompatDb, entries: M3UEntry[], totalCounts: IngestCounts): void {
  const batchSize = 100;
  for (let i = 0; i < entries.length; i += batchSize) {
    if (isIngestAborted()) break;
    const batchCounts = processM3UEntries(db, entries.slice(i, i + batchSize));
    totalCounts.live += batchCounts.live;
    totalCounts.movies += batchCounts.movies;
    totalCounts.series += batchCounts.series;
    totalCounts.radio += batchCounts.radio;
    totalCounts.total += batchCounts.total;
    emitProgress('PERSIST', totalCounts);
  }
}
