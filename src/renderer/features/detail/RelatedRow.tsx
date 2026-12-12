import React from 'react';
import { CategoryRow } from '../../components/molecules/CategoryRow';
import { PosterItemCard } from '../catalog/PosterItemCard';
import type { EnrichedCatalogItem } from '../../../shared/types/ipc';
import { DetailPanel } from './DetailExtras';

export const RELATED_TITLE = 'Títulos similares';

/** About two thirds of the regular poster card (w-44), smaller than the header poster. */
export const RELATED_CARD_CLASS = '!w-[7.5rem]';

/**
 * "Títulos similares": titles chosen by main, as small posters in the app's
 * arrow row. Always the last section. Opening one replaces the detail.
 * Hidden when empty.
 */
export function RelatedRow({
  type,
  items,
}: {
  type: 'movie' | 'series';
  items: readonly EnrichedCatalogItem[];
}): React.ReactElement | null {
  if (items.length === 0) return null;
  return (
    <DetailPanel label={RELATED_TITLE}>
      <CategoryRow<EnrichedCatalogItem>
        title={RELATED_TITLE}
        items={items}
        className="!mb-0"
        renderItem={(item) => <PosterItemCard type={type} item={item} className={RELATED_CARD_CLASS} />}
      />
    </DetailPanel>
  );
}

export default RelatedRow;
