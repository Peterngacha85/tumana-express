import { Check, Star } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router';
import { Contact } from '../../components/Contact';
import { Field, FormError } from '../../components/form';
import { StatusBadge } from '../../components/StatusBadge';
import { TripMap } from '../../components/TripMap';
import { vehicleLabel } from '../../components/VehicleChoice';
import type { AdminOrder } from '../../lib/admin';
import { api } from '../../lib/api';
import { formatDate, formatMoney, formatTime } from '../../lib/format';
import { hasRider, isFinished, packageLabel, priceNote, statusLabel, type Path } from '../../lib/orders';
import { useAdminEvents, type RiderSeen } from '../../lib/useAdminEvents';
import { useLoad } from '../../lib/useLoad';
import { OutcomeMessage } from './parts';
import { useAction } from './useAction';

interface TripData {
  order: AdminOrder & { route: Path };
  rating: { stars: number; comment: string | null; createdAt: string } | null;
}

export function TripDetail() {
  const { id = '' } = useParams();
  return <TripPage key={id} id={id} />;
}

function TripPage({ id }: { id: string }) {
  const trip = useLoad<TripData>(`/admin/orders/${id}`);
  const history = useLoad<{ points: { lat: number; lng: number }[] }>(`/admin/orders/${id}/route-history`);
  const [rider, setRider] = useState<RiderSeen | null>(null);
  const reload = () => {
    void trip.reload();
    void history.reload();
  };
  useAdminEvents({ onChange: reload, onRider: (seen) => seen.orderId === id && setRider(seen) });
  const { busy, outcome, run } = useAction(reload);

  const points = history.data?.points;
  const ridden = useMemo(() => points?.map((p): Path[number] => [p.lng, p.lat]) ?? [], [points]);

  if (!trip.data) {
    return trip.error ? (
      <div className="stack">
        <FormError message={trip.error} />
        <Link to="/admin/trips">See all trips</Link>
      </div>
    ) : (
      <p role="status" className="muted">
        Loading this trip…
      </p>
    );
  }

  const { order, rating } = trip.data;
  const refundDue = order.payment_status === 'paid' && order.status === 'cancelled' && !order.refundedAt;
  return (
    <div className="split">
      <title>{`${order.code} · Tumana Express`}</title>
      <div className="split-top stack">
        <div>
          <div className="row-title">
            <h1>{order.code}</h1>
            <StatusBadge status={order.status} />
          </div>
          <p className="muted">
            Placed {formatDate(order.createdAt)}, {formatTime(order.createdAt)}
          </p>
        </div>
        <OutcomeMessage outcome={outcome} />
        {order.cancellation && <p className="notice">{cancelText(order.cancellation)}</p>}
      </div>

      <div className="split-map">
        <TripMap
          label="Map of this trip"
          pickup={order.pickup}
          dropoff={order.dropoff}
          path={order.route}
          trail={ridden}
          rider={hasRider(order.status) ? rider : null}
        />
        <p className="map-key">
          <span>Planned route</span>
          {ridden.length > 1 && <span className="ridden">Where the rider went</span>}
        </p>
        {order.status === 'delivered' && history.data && ridden.length < 2 && (
          <p className="hint">There is no recording of this trip. Recordings are kept for 30 days.</p>
        )}
      </div>

      <div className="split-rest stack">
        <section className="panel stack" aria-labelledby="people-title">
          <h2 id="people-title">People</h2>
          <Person title="Customer" {...(order.customer ?? { name: 'Deleted', phone: null })} />
          {order.rider && <Person title={`Rider, ${vehicleLabel(order.vehicleType).toLowerCase()}`} {...order.rider} />}
          <Person title="Receiver" {...order.receiver} />
        </section>

        <section className="panel stack" aria-labelledby="progress-title">
          <h2 id="progress-title">What happened</h2>
          <ol className="timeline">
            {order.timeline.map((step, i) => (
              <li key={i} className="done">
                <span className="dot">
                  <Check size={14} strokeWidth={3} aria-hidden />
                </span>
                <span>{eventLabel(step.event)}</span>
                <span className="muted">{formatTime(step.at)}</span>
              </li>
            ))}
          </ol>
          {order.proofPhotoUrl && (
            <a href={order.proofPhotoUrl} target="_blank" rel="noreferrer">
              <img className="proof" src={order.proofPhotoUrl} alt="The delivered parcel. Opens full size." />
            </a>
          )}
          {rating && (
            <div>
              <p className="rating">
                <Star size={18} fill="currentColor" aria-hidden /> {rating.stars} out of 5
              </p>
              {rating.comment && <p>“{rating.comment}”</p>}
            </div>
          )}
        </section>

        <section className="panel stack" aria-labelledby="details-title">
          <h2 id="details-title">Order and payment</h2>
          <dl className="details">
            <dt>From</dt>
            <dd>{order.pickup.address}</dd>
            <dt>To</dt>
            <dd>{order.dropoff.address}</dd>
            <dt>Package</dt>
            <dd>{packageLabel[order.packageSize]}</dd>
            {order.notes && (
              <>
                <dt>Note</dt>
                <dd>{order.notes}</dd>
              </>
            )}
            {order.actualDistanceKm !== null && (
              <>
                <dt>Distance ridden</dt>
                <dd>{order.actualDistanceKm.toFixed(2)} km</dd>
              </>
            )}
            <dt>Payment</dt>
            <dd>{paymentText(order)}</dd>
          </dl>
          <dl className="details total">
            <dt>{priceNote(order)}</dt>
            <dd>
              <strong className="price">{formatMoney(order.price.total)}</strong>
            </dd>
          </dl>
          {(order.status === 'awaiting_payment' || refundDue) && <Link to="/admin/payments">Open Payments</Link>}
        </section>

        {!isFinished(order.status) && (
          <CancelTrip
            order={order}
            busy={busy}
            onCancel={(reason) => void run(() => api.post(`/admin/orders/${id}/cancel`, { reason }), `${order.code} is cancelled.`)}
          />
        )}
      </div>
    </div>
  );
}

interface CancelTripProps {
  order: AdminOrder;
  busy: boolean;
  onCancel: (reason: string) => void;
}

function CancelTrip({ order, busy, onCancel }: CancelTripProps) {
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  if (!asking) {
    return (
      <div>
        <button type="button" className="button small secondary" onClick={() => setAsking(true)}>
          Cancel this order
        </button>
      </div>
    );
  }
  return (
    <form
      className="panel stack"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (reason.trim().length < 2) return setError('Say why you are cancelling');
        onCancel(reason.trim());
      }}
    >
      <Field
        label="Why are you cancelling?"
        autoFocus
        maxLength={300}
        value={reason}
        onChange={(value) => {
          setReason(value);
          setError('');
        }}
        error={error}
        hint={order.rider ? 'The customer and the rider see this.' : 'The customer sees this.'}
      />
      {order.payment_status === 'paid' && <p>This order is paid. Afterwards it shows in Payments, under Money to give back.</p>}
      <div className="confirm">
        <button type="submit" className="button small primary" disabled={busy}>
          Cancel order
        </button>
        <button type="button" className="button small secondary" onClick={() => setAsking(false)}>
          Keep it
        </button>
      </div>
    </form>
  );
}

function Person({ title, name, phone }: { title: string; name: string; phone: string | null }) {
  return (
    <div className="person">
      <p>
        <span className="muted">{title}</span> <strong>{name}</strong>
      </p>
      {phone && <Contact phone={phone} />}
    </div>
  );
}

const eventLabel = (event: AdminOrder['timeline'][number]['event']) =>
  event === 'arrived_at_pickup' ? 'Arrived at pickup' : event === 'arrived_at_dropoff' ? 'Arrived at drop-off' : statusLabel[event];

function cancelText({ by, reason, late }: NonNullable<AdminOrder['cancellation']>): string {
  if (by === 'admin') return `Cancelled by an admin: ${reason}`;
  return late ? 'Cancelled by the customer, more than 2 minutes after a rider accepted.' : 'Cancelled by the customer.';
}

function paymentText(order: AdminOrder): string {
  if (order.refundedAt) return `Refunded ${formatDate(order.refundedAt)}`;
  if (order.payment_status === 'paid') return `Paid ${formatDate(order.paidAt ?? order.createdAt)}`;
  if (order.cash) {
    const collected = `${formatMoney(order.cash.amount)} in cash`;
    return order.cash.handedOverAt ? `${collected}, received` : `${collected}, still with the rider`;
  }
  return order.payment_method === 'cash_on_delivery' ? 'Cash on delivery' : 'Not paid yet';
}
