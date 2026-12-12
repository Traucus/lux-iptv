// @vitest-environment happy-dom
/**
 * CategoryRow — the single horizontal row: no scrollbar, arrows only where
 * there is more content, shown on hover (CSS group-hover), cards keep their
 * own width (no fixed 180 px slot that a 224 px channel card overflows).
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { CategoryRow } from '../../../src/renderer/components/molecules/CategoryRow';

type Metrics = { scrollWidth: number; clientWidth: number; scrollLeft: number };

function setMetrics(el: HTMLElement, metrics: Metrics): void {
  for (const [key, value] of Object.entries(metrics)) {
    Object.defineProperty(el, key, { configurable: true, value });
  }
}

const items = Array.from({ length: 12 }, (_, index) => ({ id: index + 1, name: `Item ${index + 1}` }));

function renderRow(props: Partial<React.ComponentProps<typeof CategoryRow<{ id: number; name: string }>>> = {}) {
  return render(
    <CategoryRow<{ id: number; name: string }>
      title="Fila"
      items={items}
      renderItem={(entry) => <div className="w-56">{entry.name}</div>}
      {...props}
    />,
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('CategoryRow', () => {
  it('renders nothing for an empty row', () => {
    const { container } = render(
      <CategoryRow title="Vacía" items={[]} renderItem={() => null} />,
    );
    expect(container.innerHTML).toBe('');
  });

  it('hides the scrollbar and lets each card keep its width', () => {
    renderRow();
    const track = screen.getByTestId('category-row-track');
    expect(track.className).toContain('scrollbar-none');
    expect(track.className).toContain('overflow-x-auto');
    const slot = track.firstElementChild as HTMLElement;
    expect(slot.className).toBe('flex-none');
    expect(slot.className).not.toMatch(/w-\[/);
  });

  it('shows no arrows when everything fits', () => {
    renderRow();
    expect(screen.queryByRole('button', { name: 'Desplazar a la derecha' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Desplazar a la izquierda' })).toBeNull();
  });

  it('shows only the arrows that have content in their direction and scrolls', () => {
    renderRow();
    const track = screen.getByTestId('category-row-track');
    const scrollBy = vi.fn();
    Object.defineProperty(track, 'scrollBy', { configurable: true, value: scrollBy });

    setMetrics(track, { scrollWidth: 2000, clientWidth: 500, scrollLeft: 0 });
    fireEvent.mouseEnter(screen.getByTestId('category-row'));
    const right = screen.getByRole('button', { name: 'Desplazar a la derecha' });
    expect(right.className).toContain('group-hover:opacity-100');
    expect(screen.queryByRole('button', { name: 'Desplazar a la izquierda' })).toBeNull();
    fireEvent.click(right);
    expect(scrollBy).toHaveBeenCalledWith({ left: 400, behavior: 'smooth' });

    setMetrics(track, { scrollWidth: 2000, clientWidth: 500, scrollLeft: 1500 });
    fireEvent.scroll(track);
    expect(screen.getByRole('button', { name: 'Desplazar a la izquierda' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Desplazar a la derecha' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Desplazar a la izquierda' }));
    expect(scrollBy).toHaveBeenLastCalledWith({ left: -400, behavior: 'smooth' });
  });

  it('offers "Ver todo" only when the category has more than it shows', () => {
    const onSeeAll = vi.fn();
    const { rerender } = renderRow({ totalCount: 40, onSeeAll });
    fireEvent.click(screen.getByRole('button', { name: 'Ver todo (40)' }));
    expect(onSeeAll).toHaveBeenCalled();
    rerender(
      <CategoryRow<{ id: number; name: string }>
        title="Fila"
        items={items}
        totalCount={12}
        onSeeAll={onSeeAll}
        renderItem={(entry) => <div>{entry.name}</div>}
      />,
    );
    expect(screen.queryByRole('button', { name: /Ver todo/ })).toBeNull();
  });
});
