import React from 'react';
import { useCatalogGroups } from '../../queries/use-catalog';
import type { CatalogType } from '../../../shared/types/ipc';
import { categoryLabel } from './section-state';

export interface CategoryListProps {
  type: CatalogType;
  selected: string | null;
  onSelect: (group: string | null) => void;
}

/**
 * CategoryList — text list of the section's categories, left of the content.
 * "Todas" goes back to every category.
 */
export function CategoryList({ type, selected, onSelect }: CategoryListProps): React.ReactElement {
  const { data: groups = [] } = useCatalogGroups(type);

  const itemClass = (active: boolean): string =>
    [
      'w-full text-left px-3 py-1.5 rounded-md text-sm truncate transition-colors',
      active ? 'bg-primary-500/20 text-white font-medium' : 'text-gray-400 hover:text-white hover:bg-glass-light',
    ].join(' ');

  return (
    <nav
      aria-label="Categorías"
      className="hidden md:block w-52 flex-shrink-0 sticky top-0 self-start max-h-[calc(100vh-3rem)] overflow-y-auto scrollbar-none"
      data-testid="category-list"
    >
      <h2 className="px-3 mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">Categorías</h2>
      <ul className="flex flex-col gap-0.5">
        <li>
          <button
            type="button"
            className={itemClass(selected == null)}
            aria-current={selected == null ? 'true' : undefined}
            onClick={() => onSelect(null)}
          >
            Todas
          </button>
        </li>
        {groups.map((group) => (
          <li key={group}>
            <button
              type="button"
              className={itemClass(selected === group)}
              aria-current={selected === group ? 'true' : undefined}
              title={categoryLabel(group)}
              onClick={() => onSelect(group)}
            >
              {categoryLabel(group)}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export default CategoryList;
