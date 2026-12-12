import React, { useState } from 'react';
import { SidebarNavItem } from '../molecules/SidebarNavItem';
import {
  ICON_EPG,
  ICON_FAVORITES,
  ICON_HOME,
  ICON_LIVE,
  ICON_MOVIES,
  ICON_SERIES,
  ICON_SETTINGS,
} from './sidebar-icons';

export type SidebarSection =
  | 'home'
  | 'live'
  | 'movies'
  | 'series'
  | 'favorites'
  | 'epg'
  | 'settings';

export interface SidebarProps {
  active?: SidebarSection | null;
  onSelect?: (section: SidebarSection) => void;
  className?: string;
}

interface NavEntry {
  key: SidebarSection;
  label: string;
  icon: React.ReactNode;
}

/** Spanish labels, in the order the spec fixes. Search stays out until it has a screen. */
export const NAV_ENTRIES: readonly NavEntry[] = [
  { key: 'home', label: 'Inicio', icon: ICON_HOME },
  { key: 'live', label: 'En vivo', icon: ICON_LIVE },
  { key: 'movies', label: 'Películas', icon: ICON_MOVIES },
  { key: 'series', label: 'Series', icon: ICON_SERIES },
  { key: 'favorites', label: 'Favoritos', icon: ICON_FAVORITES },
  { key: 'epg', label: 'Guía', icon: ICON_EPG },
  { key: 'settings', label: 'Ajustes', icon: ICON_SETTINGS },
];

export function Sidebar({ active = 'home', onSelect, className = '' }: SidebarProps): React.ReactElement {
  const [expanded, setExpanded] = useState(false);
  const widthClass = expanded ? 'w-64' : 'w-20';

  return (
    <aside
      className={`relative h-full ${widthClass} flex-shrink-0 transition-[width] duration-300 glass border-r border-white/10 ${className}`}
      aria-label="Navegación principal"
      data-testid="app-sidebar"
      onMouseEnter={() => setExpanded(true)}
      onMouseLeave={() => setExpanded(false)}
    >
      <nav className="flex flex-col gap-1 p-3">
        {NAV_ENTRIES.map((entry) => (
          <SidebarNavItem
            key={entry.key}
            icon={entry.icon}
            label={entry.label}
            active={entry.key === active}
            expanded={expanded}
            onSelect={onSelect ? () => onSelect(entry.key) : undefined}
          />
        ))}
      </nav>
    </aside>
  );
}

export default Sidebar;
