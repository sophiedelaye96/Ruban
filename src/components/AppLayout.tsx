import type { ReactNode } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import { useMe } from '../lib/auth';
import { useMyReservations } from '../lib/api';
import { Icon } from './Icon';

export function AppLayout({ children }: { children?: ReactNode }) {
  const me = useMe();
  const { pathname } = useLocation();
  const { data: res } = useMyReservations(me);
  const toBuy = res?.filter((r) => r.status === 'reserved').length ?? 0;
  return (
    <div className="app app--nav">
      {children ?? <Outlet />}
      <nav className="bottomnav" aria-label="Navigation principale">
        <div className="bottomnav__inner">
          <NavLink to="/" end className={({ isActive }) => (isActive || pathname.startsWith('/salon') ? 'active' : '')}>
            <Icon name="home" /> Mes salons
          </NavLink>
          <NavLink to="/reservations">
            <Icon name="bag" /> À offrir
            {toBuy > 0 && <span className="badge">{toBuy}</span>}
          </NavLink>
          <NavLink to="/profil">
            <Icon name="user" /> Profil
          </NavLink>
        </div>
      </nav>
    </div>
  );
}
