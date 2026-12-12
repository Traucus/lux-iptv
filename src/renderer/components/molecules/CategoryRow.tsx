import React, { useCallback, useEffect, useRef, useState } from 'react';

export interface CategoryRowItem {
  id: number;
  name: string;
  cover: string | null;
  year?: number | null;
}

export interface CategoryRowProps<T> {
  title: string;
  items: readonly T[];
  renderItem: (item: T, index: number) => React.ReactNode;
  /** Stable key per item. Defaults to `item.id` when present, else the index. */
  itemKey?: (item: T, index: number) => React.Key;
  totalCount?: number;
  onSeeAll?: () => void;
  /** Item brought to the start of the row when it mounts or this changes. */
  scrollToIndex?: number | null;
  className?: string;
}

type Overflow = { left: boolean; right: boolean };

function readOverflow(el: HTMLDivElement | null): Overflow {
  if (!el) return { left: false, right: false };
  const maxScroll = el.scrollWidth - el.clientWidth;
  return { left: el.scrollLeft > 1, right: maxScroll - el.scrollLeft > 1 };
}

function defaultKey<T>(item: T, index: number): React.Key {
  if (item && typeof item === 'object' && 'id' in item) {
    const id = (item as { id: unknown }).id;
    if (typeof id === 'number' || typeof id === 'string') return id;
  }
  return index;
}

/**
 * CategoryRow — the one horizontal row of the app (Inicio, sections,
 * favorites, cast). No scrollbar: it scrolls with arrow buttons that appear
 * while the pointer is over the row and only in a direction that has more
 * content. Each card keeps its own width, so wide cards never overlap.
 */
export function CategoryRow<T>({
  title,
  items,
  renderItem,
  itemKey = defaultKey,
  totalCount,
  onSeeAll,
  scrollToIndex = null,
  className = '',
}: CategoryRowProps<T>): React.ReactElement | null {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState<Overflow>({ left: false, right: false });

  const update = useCallback(() => {
    setOverflow((prev) => {
      const next = readOverflow(scrollRef.current);
      return prev.left === next.left && prev.right === next.right ? prev : next;
    });
  }, []);

  useEffect(() => {
    update();
    const el = scrollRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [update, items.length]);

  // Only the row scrolls: scrollIntoView would also move the page.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || scrollToIndex == null || scrollToIndex <= 0) return;
    const child = el.children[scrollToIndex];
    if (!(child instanceof HTMLElement)) return;
    el.scrollLeft = Math.max(0, child.offsetLeft - el.offsetLeft);
    update();
  }, [scrollToIndex, items.length, update]);

  if (items.length === 0) return null;

  const scroll = (direction: 'left' | 'right'): void => {
    const el = scrollRef.current;
    if (!el) return;
    const amount = el.clientWidth * 0.8;
    el.scrollBy({ left: direction === 'left' ? -amount : amount, behavior: 'smooth' });
  };

  const showSeeAll = onSeeAll && (totalCount === undefined || totalCount > items.length);

  return (
    <section className={`mb-8 ${className}`} aria-label={title}>
      <div className="flex items-center justify-between mb-3 px-1">
        <h2 className="text-lg font-semibold text-white">{title}</h2>
        {showSeeAll ? (
          <button
            type="button"
            onClick={onSeeAll}
            className="text-sm text-blue-400 hover:text-blue-300 transition-colors"
          >
            Ver todo{totalCount !== undefined ? ` (${totalCount})` : ''}
          </button>
        ) : null}
      </div>

      <div className="relative group" data-testid="category-row" onMouseEnter={update}>
        {overflow.left ? (
          <ArrowButton direction="left" onClick={() => scroll('left')} />
        ) : null}
        <div
          ref={scrollRef}
          onScroll={update}
          data-testid="category-row-track"
          className="flex gap-3 overflow-x-auto overflow-y-hidden pb-2 scrollbar-none"
          style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
        >
          {items.map((item, index) => (
            <div key={itemKey(item, index)} className="flex-none">
              {renderItem(item, index)}
            </div>
          ))}
        </div>
        {overflow.right ? (
          <ArrowButton direction="right" onClick={() => scroll('right')} />
        ) : null}
      </div>
    </section>
  );
}

function ArrowButton({
  direction,
  onClick,
}: {
  direction: 'left' | 'right';
  onClick: () => void;
}): React.ReactElement {
  const side = direction === 'left' ? 'left-0 rounded-l' : 'right-0 rounded-r';
  return (
    <button
      type="button"
      onClick={onClick}
      className={`absolute ${side} top-0 bottom-2 z-10 w-10 bg-black/60 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity`}
      aria-label={direction === 'left' ? 'Desplazar a la izquierda' : 'Desplazar a la derecha'}
    >
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <polyline points={direction === 'left' ? '15 18 9 12 15 6' : '9 18 15 12 9 6'} />
      </svg>
    </button>
  );
}

export default CategoryRow;
