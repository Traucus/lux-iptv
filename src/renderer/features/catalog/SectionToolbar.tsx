import React, { useEffect, useRef, useState } from 'react';
import { useCatalogFacets } from '../../queries/use-catalog';
import type { SectionKey, SectionState } from './section-state';

export const SEARCH_DEBOUNCE_MS = 300;

export interface SectionToolbarProps {
  type: 'live' | 'movie' | 'series';
  sectionLabel: string;
  state: SectionState;
  active: boolean;
  onChange: (key: SectionKey, value: string | null) => void;
  onClear: () => void;
}

const SELECT_CLASS =
  'px-3 py-2 rounded-lg bg-glass border border-white/10 text-sm text-white focus:outline-none focus:ring-2 focus:ring-primary-500/50';

/**
 * SectionToolbar — search (runs in main over the whole section), sort, year,
 * quality and, for movies and series, genre. Typing is debounced 300 ms.
 */
export function SectionToolbar({
  type,
  sectionLabel,
  state,
  active,
  onChange,
  onClear,
}: SectionToolbarProps): React.ReactElement {
  const { data: facets } = useCatalogFacets(type, state.group ?? undefined);
  const [text, setText] = useState(state.search);
  const pushed = useRef(state.search);

  // Follow outside changes (clear, back button) without fighting the typing.
  useEffect(() => {
    if (state.search !== pushed.current) {
      pushed.current = state.search;
      setText(state.search);
    }
  }, [state.search]);

  useEffect(() => {
    if (text === pushed.current) return undefined;
    const timer = window.setTimeout(() => {
      pushed.current = text;
      onChange('q', text.trim() ? text : null);
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [text, onChange]);

  const showGenres = type !== 'live';
  const pendingTmdb = facets?.pendingTmdb ?? 0;

  return (
    <div className="flex flex-col gap-2 mb-6" data-testid="section-toolbar">
      <div className="flex flex-wrap items-center gap-3">
        <input
          type="search"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder="Buscar…"
          aria-label={`Buscar en ${sectionLabel}`}
          className="flex-1 min-w-[200px] max-w-md px-4 py-2 rounded-lg bg-glass border border-white/10 text-white placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-primary-500/50"
        />
        <select
          aria-label="Ordenar"
          className={SELECT_CLASS}
          value={state.sort}
          onChange={(event) => onChange('sort', event.target.value === 'name' ? null : event.target.value)}
        >
          <option value="name">A–Z</option>
          <option value="recent">Agregadas recientemente</option>
          <option value="year">Año</option>
        </select>
        <select
          aria-label="Año"
          className={SELECT_CLASS}
          value={state.year ?? ''}
          onChange={(event) => onChange('year', event.target.value || null)}
        >
          <option value="">Todos los años</option>
          {(facets?.years ?? []).map((year) => (
            <option key={year} value={year}>{year}</option>
          ))}
        </select>
        <select
          aria-label="Calidad"
          className={SELECT_CLASS}
          value={state.quality ?? ''}
          onChange={(event) => onChange('quality', event.target.value || null)}
        >
          <option value="">Todas las calidades</option>
          {(facets?.qualities ?? []).map((quality) => (
            <option key={quality} value={quality}>{quality}</option>
          ))}
        </select>
        {showGenres ? (
          <select
            aria-label="Género"
            className={SELECT_CLASS}
            value={state.genreId ?? ''}
            onChange={(event) => onChange('genre', event.target.value || null)}
          >
            <option value="">Todos los géneros</option>
            {(facets?.genres ?? []).map((genre) => (
              <option key={genre.id} value={genre.id}>{genre.name}</option>
            ))}
          </select>
        ) : null}
        {active ? (
          <button
            type="button"
            onClick={() => {
              pushed.current = '';
              setText('');
              onClear();
            }}
            className="px-3 py-2 rounded-lg text-sm text-gray-300 hover:text-white border border-white/10 hover:border-primary-500/40"
          >
            Limpiar
          </button>
        ) : null}
      </div>
      {showGenres && pendingTmdb > 0 ? (
        <p className="text-xs text-gray-400" data-testid="pending-tmdb-note">
          {pendingTmdb === 1
            ? '1 título todavía sin datos de TMDB: el filtro por género puede no incluirlo.'
            : `${pendingTmdb} títulos todavía sin datos de TMDB: el filtro por género puede no incluirlos.`}
        </p>
      ) : null}
    </div>
  );
}

export default SectionToolbar;
