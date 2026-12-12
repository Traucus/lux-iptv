import React from 'react';
import { ListRefreshButton } from '../ingest/ListRefreshButton';
import { CategoryList } from './CategoryList';
import { CatalogGrid } from './CatalogGrid';
import { CatalogRows } from './CatalogRows';
import { SectionToolbar } from './SectionToolbar';
import { categoryLabel, isGridMode, toGridFilters, useSectionState } from './section-state';

export interface SectionPageProps {
  type: 'live' | 'movie' | 'series';
  title: string;
  emptyText: string;
}

/**
 * SectionPage — En vivo, Películas and Series. Toolbar on top, category list
 * on the left. With nothing chosen: rows by category. With a search, filter,
 * sort or category: the paginated grid from main ("Ver todo" is `?group=`).
 */
export function SectionPage({ type, title, emptyText }: SectionPageProps): React.ReactElement {
  const { state, set, clear } = useSectionState();
  const grid = isGridMode(state);

  return (
    <div>
      <ListRefreshButton />
      <h1 className="text-2xl font-bold text-white mb-4">{title}</h1>
      <SectionToolbar
        type={type}
        sectionLabel={title}
        state={state}
        active={grid}
        onChange={set}
        onClear={clear}
      />
      <div className="flex gap-6">
        <CategoryList type={type} selected={state.group} onSelect={(group) => set('group', group)} />
        <div className="flex-1 min-w-0">
          {state.group != null ? (
            <div className="flex items-center gap-3 mb-4">
              <button
                type="button"
                className="text-sm text-gray-400 hover:text-white"
                onClick={() => set('group', null)}
              >
                ← Volver
              </button>
              <h2 className="text-xl font-semibold text-white">{categoryLabel(state.group)}</h2>
            </div>
          ) : null}
          {grid ? (
            <CatalogGrid type={type} filters={toGridFilters(state)} />
          ) : (
            <CatalogRows type={type} emptyText={emptyText} onSeeAll={(group) => set('group', group)} />
          )}
        </div>
      </div>
    </div>
  );
}

export default SectionPage;
