import React from 'react';
import { CategoryRow } from '../../components/molecules/CategoryRow';
import { PosterItemCard } from '../catalog/PosterItemCard';
import type { EnrichedCatalogItem } from '../../../shared/types/ipc';
import { DetailPanel } from './DetailExtras';

export const RELATED_TITLES = { movie: 'Más como esta', series: 'Series parecidas' } as const;

/**
 * "Más como esta" / "Series parecidas": titles chosen by main, as posters in
 * the app's arrow row. Opening one replaces the detail. Hidden when empty.
 */
export function RelatedRow({
  type,
  items,
}: {
  type: 'movie' | 'series';
  items: readonly EnrichedCatalogItem[];
}): React.ReactElement | null {
  if (items.length === 0) return null;
  const title = RELATED_TITLES[type];
  return (
    <DetailPanel label={title}>
      <CategoryRow<EnrichedCatalogItem>
        title={title}
        items={items}
        className="!mb-0"
        renderItem={(item) => <PosterItemCard type={type} item={item} />}
      />
    </DetailPanel>
  );
}

export default RelatedRow;
