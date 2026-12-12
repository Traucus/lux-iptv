import React, { useEffect, useRef } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Sidebar } from '../../components/organisms/Sidebar';
import { pathForSection, sectionForPath } from './navigation';

/**
 * AppShell — layout route for every screen except the player.
 *
 * The shell takes the whole window (`h-screen`, no page scroll). The sidebar
 * is a sibling of the content and never scrolls; only `<main>` scrolls, so
 * the menu stays in place however long a section is.
 */
export function AppShell(): React.ReactElement {
  const location = useLocation();
  const navigate = useNavigate();
  const contentRef = useRef<HTMLElement>(null);

  // A new screen starts at the top; a query change (filters, search) keeps the position.
  useEffect(() => {
    const el = contentRef.current;
    if (el) el.scrollTop = 0;
  }, [location.pathname]);

  return (
    <div className="h-screen flex overflow-hidden bg-surface" data-testid="app-shell">
      <Sidebar
        active={sectionForPath(location.pathname)}
        onSelect={(section) => navigate(pathForSection(section))}
        className="h-screen sticky top-0"
      />
      <main
        ref={contentRef}
        className="flex-1 min-w-0 h-screen overflow-y-auto overflow-x-hidden p-6 safe-area"
        data-testid="app-shell-content"
      >
        <Outlet />
      </main>
    </div>
  );
}

export default AppShell;
