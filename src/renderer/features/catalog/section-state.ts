import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { QUALITY_TAGS, type QualityTag } from '../../../shared/catalog-naming';
import type { CatalogSort } from '../../../shared/types/ipc';
import type { CatalogGridFilters } from '../../queries/use-catalog';

export const DEFAULT_SORT: CatalogSort = 'name';

/** URL token for the "no category" group, which main names ''. */
export const NO_CATEGORY_TOKEN = '__none';
export const NO_CATEGORY_LABEL = 'Sin categoría';

/** Display name of a category; main returns '' for items without one. */
export function categoryLabel(title: string): string {
  return title === '' ? NO_CATEGORY_LABEL : title;
}

export function groupToParam(group: string): string {
  return group === '' ? NO_CATEGORY_TOKEN : group;
}

export function groupFromParam(value: string | null): string | null {
  if (value == null || value === '') return null;
  return value === NO_CATEGORY_TOKEN ? '' : value;
}

export interface SectionState {
  search: string;
  sort: CatalogSort;
  year: number | null;
  quality: QualityTag | null;
  genreId: number | null;
  /** null: every category. '': the items without a category. */
  group: string | null;
}

export type SectionKey = 'q' | 'sort' | 'year' | 'quality' | 'genre' | 'group';

function parseNumber(value: string | null): number | null {
  if (!value) return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) ? parsed : null;
}

function parseSort(value: string | null): CatalogSort {
  return value === 'recent' || value === 'year' || value === 'name' ? value : DEFAULT_SORT;
}

function parseQuality(value: string | null): QualityTag | null {
  return (QUALITY_TAGS as readonly string[]).includes(value ?? '') ? (value as QualityTag) : null;
}

/** True when the section must show the grid instead of the rows by category. */
export function isGridMode(state: SectionState): boolean {
  return (
    state.search.trim().length > 0 ||
    state.sort !== DEFAULT_SORT ||
    state.year != null ||
    state.quality != null ||
    state.genreId != null ||
    state.group != null
  );
}

export function toGridFilters(state: SectionState): CatalogGridFilters {
  const filters: CatalogGridFilters = { sort: state.sort };
  const search = state.search.trim();
  if (search) filters.search = search;
  if (state.group != null) filters.groupTitle = state.group;
  if (state.year != null) filters.year = state.year;
  if (state.quality) filters.quality = state.quality;
  if (state.genreId != null) filters.genreId = state.genreId;
  return filters;
}

/**
 * Section toolbar state lives in the URL (`?q=&sort=&year=&quality=&genre=&group=`)
 * so "Ver todo" links (`?group=`) and the back button keep working.
 */
export function useSectionState(): {
  state: SectionState;
  set: (key: SectionKey, value: string | null) => void;
  clear: () => void;
} {
  const [params, setParams] = useSearchParams();

  const state = useMemo<SectionState>(
    () => ({
      search: params.get('q') ?? '',
      sort: parseSort(params.get('sort')),
      year: parseNumber(params.get('year')),
      quality: parseQuality(params.get('quality')),
      genreId: parseNumber(params.get('genre')),
      group: groupFromParam(params.get('group')),
    }),
    [params],
  );

  const set = useCallback(
    (key: SectionKey, value: string | null) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (key === 'group' && value != null) next.set(key, groupToParam(value));
          else if (value == null || value === '') next.delete(key);
          else next.set(key, value);
          return next;
        },
        { replace: key === 'q' },
      );
    },
    [setParams],
  );

  const clear = useCallback(() => setParams(new URLSearchParams()), [setParams]);

  return { state, set, clear };
}
