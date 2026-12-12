import type { SidebarSection } from '../../components/organisms/Sidebar';

const SECTION_PATHS: Record<SidebarSection, string> = {
  home: '/',
  live: '/live',
  movies: '/movies',
  series: '/series',
  favorites: '/favorites',
  epg: '/epg',
  settings: '/ingest',
};

export function pathForSection(section: SidebarSection): string {
  return SECTION_PATHS[section];
}

/** Sidebar entry lit for a route. A detail page lights its section. */
export function sectionForPath(pathname: string): SidebarSection | null {
  if (pathname === '/' || pathname === '') return 'home';
  if (pathname.startsWith('/live')) return 'live';
  if (pathname.startsWith('/movies') || pathname.startsWith('/content/movie')) return 'movies';
  if (pathname.startsWith('/series') || pathname.startsWith('/content/series')) return 'series';
  if (pathname.startsWith('/favorites')) return 'favorites';
  if (pathname.startsWith('/epg')) return 'epg';
  if (pathname.startsWith('/ingest')) return 'settings';
  return null;
}
