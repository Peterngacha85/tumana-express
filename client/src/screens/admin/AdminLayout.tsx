import { Banknote, Bike, ChartColumn, MapPinned, ReceiptText, Settings as SettingsIcon, ShieldCheck, Users } from 'lucide-react';
import { Suspense, useEffect, useRef } from 'react';
import { Outlet, useLocation } from 'react-router';
import { Counted } from '../../components/Counted';
import { PushCard } from '../../components/PushCard';
import { Shell } from '../../components/Shell';
import type { AdminOrderPage } from '../../lib/admin';
import type { User } from '../../lib/api';
import type { NewOrderEvent, TripUpdate } from '../../lib/events';
import { announce } from '../../lib/news';
import { useLoad } from '../../lib/useLoad';
import { useSocket } from '../../lib/useSocket';
import { useUnseen } from '../../lib/useUnseen';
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
  const trips = useUnseen('/admin/trips');
  const onSettings = useLocation().pathname === '/admin/settings'; // has the same card, to keep
  useNewRiders(pending.data);

  useSocket(true, {
    onConnect: () => {
      void pending.reload();
      void unpaid.reload();
    },
    onEvent: (event, payload) => {
      if (event === 'rider:pending') void pending.reload();
      if (event === 'order:new') {
        const { orderId, code, status } = payload as NewOrderEvent;
        if (status === 'awaiting_payment') announce(`New order ${code} is waiting for payment`, '/admin/payments');
        else {
          announce(`New delivery request ${code}`, `/admin/trips/${orderId}`);
          trips.add(orderId);
        }
      }
      if (event === 'trip:update') {
        const { orderId, status } = payload as TripUpdate;
        if (['awaiting_payment', 'searching', 'cancelled'].includes(status)) void unpaid.reload();
        if (status === 'no_rider_found') {
          announce('No rider was found for a delivery', `/admin/trips/${orderId}`);
          trips.add(orderId);
        }
      }
    },
  });

  return (
    <Shell
      home="/admin"
      menu={[
        { to: '/admin/live', label: 'Live map', icon: <MapPinned size={20} aria-hidden /> },
        { to: '/admin/trips', label: <Counted name="Trips" count={trips.count} what="with news" />, icon: <ReceiptText size={20} aria-hidden /> },
        { to: '/admin/riders', label: <Counted name="Riders" count={pending.data?.total} what="waiting for approval" />, icon: <Bike size={20} aria-hidden /> },
        { to: '/admin/customers', label: 'Customers', icon: <Users size={20} aria-hidden /> },
        { to: '/admin/payments', label: <Counted name="Payments" count={unpaid.data?.total} what="waiting for payment" />, icon: <Banknote size={20} aria-hidden /> },
        { to: '/admin/reports', label: 'Reports', icon: <ChartColumn size={20} aria-hidden /> },
        { to: '/admin/admins', label: 'Admins', icon: <ShieldCheck size={20} aria-hidden /> },
        { to: '/admin/settings', label: 'Settings', icon: <SettingsIcon size={20} aria-hidden /> },
      ]}
    >
      {!onSettings && <PushCard invite />}
      {/* The screens with a map are downloaded only when they are opened. */}
      <Suspense fallback={<p className="muted">Loading…</p>}>
        <Outlet context={{ pending, unpaid } satisfies AdminContext} />
      </Suspense>
    </Shell>
  );
}

/** Announces riders who were not in the list a moment ago, once they can be approved. */
function useNewRiders(page: UserPage | null) {
  const known = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!page) return;
    const ready = page.users.filter((u) => u.phone && u.rider?.vehicleType);
    const fresh = known.current ? ready.filter((u) => !known.current!.has(u.id)) : [];
    known.current = new Set(ready.map((u) => u.id));
    if (fresh.length === 1) announce(`${fresh[0].name} is waiting for approval as a rider`, '/admin/riders');
    else if (fresh.length > 1) announce(`${fresh.length} new riders are waiting for approval`, '/admin/riders');
  }, [page]);
}
