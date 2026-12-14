import { Banknote, Bike, ChartColumn, MapPinned, ReceiptText, Settings as SettingsIcon, ShieldCheck, Users } from 'lucide-react';
import { Suspense } from 'react';
import { Outlet } from 'react-router';
import { Shell } from '../../components/Shell';
import type { AdminOrderPage } from '../../lib/admin';
import type { User } from '../../lib/api';
import { useLoad } from '../../lib/useLoad';
import '../../styles/trips.css';
import '../../styles/admin.css';

export interface UserPage {
  users: User[];
  page: number;
  total: number;
}

/** What the pages inside the layout share, through useOutletContext. */
export interface AdminContext {
  pending: ReturnType<typeof useLoad<UserPage>>;
  unpaid: ReturnType<typeof useLoad<AdminOrderPage>>;
}

export function AdminLayout() {
  // Loaded here because the menu shows the numbers waiting on every page.
  const pending = useLoad<UserPage>('/admin/riders/pending?limit=100');
  const unpaid = useLoad<AdminOrderPage>('/admin/payments?view=awaiting_payment&limit=100');

  return (
    <Shell
      home="/admin"
      menu={[
        { to: '/admin/live', label: 'Live map', icon: <MapPinned size={20} aria-hidden /> },
        { to: '/admin/trips', label: 'Trips', icon: <ReceiptText size={20} aria-hidden /> },
        { to: '/admin/riders', label: <Counted name="Riders" count={pending.data?.total} what="waiting for approval" />, icon: <Bike size={20} aria-hidden /> },
        { to: '/admin/customers', label: 'Customers', icon: <Users size={20} aria-hidden /> },
        { to: '/admin/payments', label: <Counted name="Payments" count={unpaid.data?.total} what="waiting for payment" />, icon: <Banknote size={20} aria-hidden /> },
        { to: '/admin/reports', label: 'Reports', icon: <ChartColumn size={20} aria-hidden /> },
        { to: '/admin/admins', label: 'Admins', icon: <ShieldCheck size={20} aria-hidden /> },
        { to: '/admin/settings', label: 'Settings', icon: <SettingsIcon size={20} aria-hidden /> },
      ]}
    >
      {/* The screens with a map are downloaded only when they are opened. */}
      <Suspense fallback={<p className="muted">Loading…</p>}>
        <Outlet context={{ pending, unpaid } satisfies AdminContext} />
      </Suspense>
    </Shell>
  );
}

function Counted({ name, count = 0, what }: { name: string; count?: number; what: string }) {
  return (
    <>
      {name}
      {count > 0 && (
        <span className="count">
          {count}
          <span className="sr-only"> {what}</span>
        </span>
      )}
    </>
  );
}
