import { House, ReceiptText, UserRound } from 'lucide-react';
import { Suspense } from 'react';
import { Outlet } from 'react-router';
import { Counted } from '../../components/Counted';
import { Shell } from '../../components/Shell';
import type { TripUpdate } from '../../lib/events';
import { announce } from '../../lib/news';
import { useSocket } from '../../lib/useSocket';
import { useUnseen } from '../../lib/useUnseen';
import '../../styles/trips.css';

const menu = (news: number) => [
  { to: '/', label: 'Home', icon: <House size={20} aria-hidden />, exact: true },
  { to: '/trips', label: <Counted name="Trips" count={news} what="with news" />, icon: <ReceiptText size={20} aria-hidden /> },
  { to: '/profile', label: 'Profile', icon: <UserRound size={20} aria-hidden /> },
];

/** The moments worth a sound. Everything else the customer did themselves, or sees on the map. */
const news: Partial<Record<NonNullable<TripUpdate['event']>, string>> = {
  accepted: 'We found a rider for your parcel',
  arrived_at_pickup: 'Your rider is at the pickup',
  picked_up: 'Your parcel has been picked up',
  arrived_at_dropoff: 'Your rider is at the drop-off',
  delivered: 'Your parcel was delivered',
  no_rider_found: 'No rider is free right now. You can try again.',
};

function textFor(event: string, update: TripUpdate) {
  if (event === 'order:paid') return 'We got your payment and are looking for a rider';
  if (event !== 'trip:update' || !update.event) return undefined;
  if (update.event === 'cancelled') return update.cancelledBy === 'admin' ? 'Tumana cancelled your delivery' : undefined;
  return news[update.event];
}

export function CustomerLayout() {
  const trips = useUnseen('/trips');
  useSocket(true, {
    onConnect: () => {},
    onEvent: (event, payload) => {
      const update = payload as TripUpdate;
      const text = textFor(event, update);
      if (!text) return;
      announce(text, `/trips/${update.orderId}`);
      trips.add(update.orderId);
    },
  });

  return (
    <Shell home="/" menu={menu(trips.count)}>
      {/* The screens with a map are downloaded only when they are opened. */}
      <Suspense fallback={<p className="muted">Loading…</p>}>
        <Outlet />
      </Suspense>
    </Shell>
  );
}
