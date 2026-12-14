import { House, ReceiptText, UserRound } from 'lucide-react';
import { Suspense } from 'react';
import { Outlet } from 'react-router';
import { Shell } from '../../components/Shell';
import '../../styles/trips.css';

const menu = [
  { to: '/', label: 'Home', icon: <House size={20} aria-hidden />, exact: true },
  { to: '/trips', label: 'Trips', icon: <ReceiptText size={20} aria-hidden /> },
  { to: '/profile', label: 'Profile', icon: <UserRound size={20} aria-hidden /> },
];

export function CustomerLayout() {
  return (
    <Shell home="/" menu={menu}>
      {/* The screens with a map are downloaded only when they are opened. */}
      <Suspense fallback={<p className="muted">Loading…</p>}>
        <Outlet />
      </Suspense>
    </Shell>
  );
}
