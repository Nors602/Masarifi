import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { X } from 'lucide-react';
import { PAGES } from '../../shared/constants/pages';
import { useTheme } from '../providers/useTheme';
import { Button } from '../../presentation/components/ui';

export function AppLayout() {
  const [moreOpen, setMoreOpen] = useState(false);
  const { theme, toggle } = useTheme();
  const primary = PAGES.slice(0, 4);
  const secondary = PAGES.slice(4);

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <Link className="brand" to="/">مصاريفي</Link>
        <nav aria-label="التنقل الرئيسي">
          {PAGES.map(({ path, title, icon: Icon }) => (
            <NavLink key={path} to={path} end={path === '/'} className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
              <Icon size={19} aria-hidden="true" />{title}
            </NavLink>
          ))}
        </nav>
        <Button variant="secondary" aria-label={`الوضع ${theme === 'light' ? 'الداكن' : 'الفاتح'}`} onClick={toggle}>
          {theme === 'light' ? 'الوضع الداكن' : 'الوضع الفاتح'}
        </Button>
      </aside>
      <main className="main-content"><Outlet /></main>
      <nav className="mobile-nav" aria-label="التنقل">
        {primary.map(({ path, title, icon: Icon }) => (
          <NavLink key={path} to={path} end={path === '/'} aria-label={title} className={({ isActive }) => `mobile-link${isActive ? ' active' : ''}`}>
            <Icon size={20} aria-hidden="true" /><span>{title}</span>
          </NavLink>
        ))}
        <Button variant="secondary" aria-label="المزيد" onClick={() => setMoreOpen(true)}>المزيد</Button>
      </nav>
      {moreOpen && (
        <div className="modal-backdrop">
          <section className="modal mobile-menu" role="dialog" aria-modal="true" aria-label="المزيد">
            <div className="menu-heading"><h2>المزيد</h2><Button variant="secondary" aria-label="إغلاق" onClick={() => setMoreOpen(false)}><X size={18} /></Button></div>
            {secondary.map(({ path, title, icon: Icon }) => (
              <NavLink key={path} to={path} className="nav-link" onClick={() => setMoreOpen(false)}>
                <Icon size={19} aria-hidden="true" />{title}
              </NavLink>
            ))}
            <Button variant="secondary" onClick={toggle}>{theme === 'light' ? 'الوضع الداكن' : 'الوضع الفاتح'}</Button>
          </section>
        </div>
      )}
    </div>
  );
}
