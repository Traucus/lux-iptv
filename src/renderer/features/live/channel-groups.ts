import {
  channelBaseName,
  qualityFromName,
  QUALITY_ORDER,
  type QualityTag,
} from '../../../shared/catalog-naming';
import type { EnrichedCatalogItem } from '../../../shared/types/ipc';

export interface ChannelEntry {
  item: EnrichedCatalogItem;
  quality: QualityTag | null;
  /** Button text: the quality tag, numbered when two entries share it. */
  label: string;
}

export interface ChannelGroup {
  key: string;
  /** Base name for a grouped channel; the provider name for a single entry. */
  name: string;
  /** Entry a click on the card plays: best quality first (4K > FHD > HD > HQ > SD > LQ). */
  best: EnrichedCatalogItem;
  /** Entries best first. Length 1 means a plain card. */
  entries: ChannelEntry[];
}

function rank(quality: QualityTag | null): number {
  return quality ? QUALITY_ORDER.indexOf(quality) : QUALITY_ORDER.length;
}

function labelEntries(entries: Array<Omit<ChannelEntry, 'label'>>): ChannelEntry[] {
  const seen = new Map<string, number>();
  return entries.map((entry) => {
    const base = entry.quality ?? 'Opción';
    const count = (seen.get(base) ?? 0) + 1;
    seen.set(base, count);
    return { ...entry, label: count === 1 ? base : `${base} ${count}` };
  });
}

/**
 * Groups the entries of one channel inside a category: names that differ only
 * by a quality tag or an `op2`/`op3` suffix become one group. A name that
 * reduces to nothing, or that has no sibling, stays on its own.
 * Group order follows the first appearance in the provider list.
 */
export function groupChannels(items: readonly EnrichedCatalogItem[]): ChannelGroup[] {
  const buckets = new Map<string, { base: string; members: EnrichedCatalogItem[] }>();
  for (const item of items) {
    const base = channelBaseName(item.name) || item.name;
    const key = `${item.groupTitle ?? ''}\u0000${base.toLocaleLowerCase()}`;
    const bucket = buckets.get(key);
    if (bucket) bucket.members.push(item);
    else buckets.set(key, { base, members: [item] });
  }

  const groups: ChannelGroup[] = [];
  for (const [key, { base, members }] of buckets) {
    const sorted = members
      .map((item) => ({ item, quality: item.quality ?? qualityFromName(item.name) }))
      .sort((a, b) => rank(a.quality) - rank(b.quality));
    const entries = labelEntries(sorted);
    const best = entries[0]?.item ?? members[0];
    if (!best) continue;
    groups.push({
      key,
      name: members.length > 1 ? base : best.name,
      best,
      entries,
    });
  }
  return groups;
}
