import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { ConfirmButton } from '../../components/ConfirmButton';
import { FormError } from '../../components/form';
import { TripMap } from '../../components/TripMap';
import { api } from '../../lib/api';
import { canCancel, hasRider, isFinished, isPickedUp, type Order } from '../../lib/orders';
import { useLoad } from '../../lib/useLoad';
import { useTripSocket, type RiderPosition } from '../../lib/useTripSocket';
import { RateRider } from './RateRider';
import { Receipt, RiderCard, Timeline } from './tripParts';

/** After this long without a position, the countdown would be a guess. */
const STALE_AFTER_MS = 45_000;

export function Trip() {
  const { id = '' } = useParams();
  // A new page for every trip, so nothing from the last one lingers.
  return <TripPage key={id} id={id} />;
}

function TripPage({ id }: { id: string }) {
  const { data, error, reload } = useLoad<{ order: Order; supportPhone: string | null }>(`/orders/${id}`);
  const [seen, setSeen] = useState<RiderPosition | null>(null);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const order = data?.order;
  const status = order?.status;

  useTripSocket(id, !!status && !isFinished(status) && status !== 'no_rider_found', {
    onChange: () => void reload(),
    onPosition: setSeen,
  });

  useEffect(() => {
    if (!seen) return;
    const timer = setTimeout(() => setSeen(null), STALE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [seen]);

  if (!order || !status) {
    return error ? (
      <div className="stack">
        <FormError message={error} />
        <Link to="/trips">See all your trips</Link>
      </div>
    ) : (
      <p role="status" className="muted">
        Loading your delivery…
      </p>
    );
  }

  const act = async (path: string, body?: object) => {
    setBusy(true);
    setProblem('');
    try {
      await api.post(`/orders/${id}/${path}`, body);
    } catch (err) {
      setProblem(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setBusy(false);
      void reload();
    }
  };

  const running = hasRider(status);
  const position = running ? seen : null;
  return (
    <div className="split">
      <title>{`Delivery ${order.code} · Tumana Express`}</title>
      <div className="split-top stack">
        <Headline order={order} supportPhone={data.supportPhone} position={position} />
        {status === 'delivered' && order.ratingStars === null && order.rider && (
          <RateRider orderId={id} riderName={order.rider.name} onRated={() => void reload()} />
        )}
        {order.rider && status !== 'cancelled' && <RiderCard rider={order.rider} />}
      </div>

      <div className="split-map">
        <TripMap
          label="Map of this delivery"
          pickup={order.pickup}
          dropoff={order.dropoff}
          path={running && !isPickedUp(status) && order.approachRoute.length ? order.approachRoute : order.route}
          rider={position}
        />
      </div>

      <div className="split-rest stack">
        {(running || status === 'delivered') && <Timeline order={order} />}
        <FormError message={problem || error} />
        {status === 'no_rider_found' && (
          <button type="button" className="button primary" disabled={busy} onClick={() => void act('retry')}>
            Try again
          </button>
        )}
        {canCancel(status) && (
          <div>
            <ConfirmButton
              label="Cancel order"
              question="Cancel this delivery?"
              disabled={busy}
              onConfirm={() => void act('cancel', {})}
            />
          </div>
        )}
        {isPickedUp(status) && data.supportPhone && (
          <p className="muted">
            The parcel is on its way. To stop the delivery, call us on <a href={`tel:${data.supportPhone}`}>{data.supportPhone}</a>.
          </p>
        )}
        <Receipt order={order} />
        {isFinished(status) && (
          <Link to="/order" className="button secondary">
            Order another delivery
          </Link>
        )}
      </div>
    </div>
  );
}

interface HeadlineProps {
  order: Order;
  supportPhone: string | null;
  position: RiderPosition | null;
}

function Headline({ order, supportPhone, position }: HeadlineProps) {
  const { title, detail, searching } = describe(order, supportPhone, position);
  return (
    <div className="headline" aria-live="polite">
      {searching && <span className="spinner" aria-hidden />}
      <div>
        <h1>{title}</h1>
        <p className="muted">{detail}</p>
        {order.status === 'awaiting_payment' && supportPhone && (
          <a href={`tel:${supportPhone}`} className="button primary">
            Call {supportPhone}
          </a>
        )}
      </div>
    </div>
  );
}

function describe(order: Order, supportPhone: string | null, position: RiderPosition | null) {
  const name = order.rider?.name.split(' ')[0] ?? 'Your rider';
  const arrived = (event: string) => order.timeline.some((t) => t.event === event);
  const minutes = position && Math.ceil(position.etaSeconds / 60);
  const arriving = minutes === null ? null : minutes <= 1 ? 'Arriving now' : `Arriving in ${minutes} min`;

  switch (order.status) {
    case 'awaiting_payment':
      return {
        title: 'Waiting for your payment',
        detail: supportPhone
          ? 'Call us to arrange payment. We look for a rider as soon as it is confirmed.'
          : 'Contact us to arrange payment. We look for a rider as soon as it is confirmed.',
      };
    case 'searching':
      return { title: 'Looking for a rider nearby', detail: 'This usually takes a minute or two.', searching: true };
    case 'no_rider_found':
      return { title: 'No rider is free right now', detail: 'You can try again, or cancel and pick another vehicle.' };
    case 'accepted':
    case 'heading_to_pickup':
      if (arrived('arrived_at_pickup')) return { title: `${name} is at the pickup`, detail: 'Hand over the parcel.' };
      return { title: arriving ?? `${name} is coming`, detail: arriving ? `${name} is on the way to the pickup.` : 'Heading to the pickup.' };
    case 'picked_up':
    case 'on_the_way':
      if (arrived('arrived_at_dropoff')) return { title: `${name} is at the drop-off`, detail: `Handing over to ${order.receiver.name}.` };
      return { title: arriving ?? 'On the way', detail: `${name} has your parcel and is going to the drop-off.` };
    case 'delivered':
      return { title: 'Delivered', detail: `Your parcel reached ${order.receiver.name}.` };
    case 'cancelled':
      return {
        title: 'Cancelled',
        detail: order.cancellation?.by === 'admin' ? `Cancelled by Tumana: ${order.cancellation.reason}` : 'You cancelled this delivery.',
      };
  }
}
