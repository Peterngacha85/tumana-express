import type { ReactNode } from 'react';
import { Link, NavLink } from 'react-router';
import { useUser } from '../auth/AuthContext';
import '../styles/shell.css';
import { SignOutButton } from './SignOutButton';
import { SoundButton } from './SoundButton';

export interface MenuItem {
  to: string;
  label: ReactNode;
  icon: ReactNode;
  /** Only highlighted on this exact page, not on pages below it. */
  exact?: boolean;
}

/** Page layout for signed-in areas: tabs on phones, a sidebar on wide screens. */
export function Shell({ home, menu, children }: { home: string; menu: MenuItem[]; children: ReactNode }) {
  const user = useUser();
  return (
    <div className="shell">
      <header className="shell-side">
        <Link to={home} className="wordmark">
          <img src="/favicon.svg" alt="" />
          Tumana Express
        </Link>
        <nav aria-label="Main" className={menu.length > 3 ? 'many' : undefined}>
          {menu.map((item) => (
            <NavLink key={item.to} to={item.to} end={item.exact}>
              {item.icon}
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="shell-me">
          <SoundButton />
          <span className="shell-email">{user.email}</span>
          <SignOutButton />
        </div>
      </header>
      <main className="shell-main">{children}</main>
    </div>
  );
}
