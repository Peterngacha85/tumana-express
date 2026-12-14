import { Check, Star, UserRound } from 'lucide-react';
import { Contact } from '../../components/Contact';
import { vehicleLabel } from '../../components/VehicleChoice';
import { formatDate, formatMoney, formatTime } from '../../lib/format';
import { packageLabel, priceNote, type Order } from '../../lib/orders';

export function RiderCard({ rider }: { rider: NonNullable<Order['rider']> }) {
  const { average, count } = rider.rating;
  return (
    <div className="panel rider-card">
      {rider.photoUrl ? (
        <img className="avatar" src={rider.photoUrl} alt={`Photo of ${rider.name}`} referrerPolicy="no-referrer" />
      ) : (
        <div className="avatar">
          <UserRound aria-hidden />
        </div>
      )}
      <div className="row-text">
        <strong>{rider.name}</strong>
        <span>{vehicleLabel(rider.vehicleType)}</span>
        <span className="muted rating">
          {average === null ? (
            'New rider'
          ) : (
            <>
              <Star size={16} fill="currentColor" aria-hidden />
              {average.toFixed(1)} from {count} {count === 1 ? 'delivery' : 'deliveries'}
            </>
          )}
        </span>
      </div>
      {rider.phone && <Contact phone={rider.phone} />}
    </div>
  );
}

const steps = [
  ['accepted', 'Accepted'],
  ['heading_to_pickup', 'Heading to pickup'],
  ['picked_up', 'Picked up'],
  ['on_the_way', 'On the way'],
  ['delivered', 'Delivered'],
] as const;

export function Timeline({ order }: { order: Order }) {
  return (
    <ol className="timeline" aria-label="Progress">
      {steps.map(([event, label]) => {
        // The last one counts: after "try again" an order can be accepted a second time.
        const done = order.timeline.findLast((t) => t.event === event);
        return (
          <li key={event} className={done ? 'done' : ''} aria-current={order.status === event ? 'step' : undefined}>
            <span className="dot">{done && <Check size={14} strokeWidth={3} aria-hidden />}</span>
            <span>{label}</span>
            <span className="muted">{done ? formatTime(done.at) : ''}</span>
          </li>
        );
      })}
    </ol>
  );
}

const paymentText = (order: Order) => {
  if (order.payment_method === 'cash_on_delivery') {
    return order.payment_status === 'cod_collected' ? 'Paid in cash' : 'Cash on delivery';
  }
  return order.payment_status === 'paid' ? 'Paid before dispatch' : 'To be paid before dispatch';
};

export function Receipt({ order }: { order: Order }) {
  return (
    <section className="panel stack" aria-labelledby="receipt-title">
      <h2 id="receipt-title">{order.status === 'delivered' ? 'Receipt' : 'Order details'}</h2>
      <dl className="details">
        <dt>Order</dt>
        <dd>{order.code}</dd>
        <dt>Placed</dt>
        <dd>
          {formatDate(order.createdAt)}, {formatTime(order.createdAt)}
        </dd>
        <dt>From</dt>
        <dd>{order.pickup.address}</dd>
        <dt>To</dt>
        <dd>{order.dropoff.address}</dd>
        <dt>Receiver</dt>
        <dd>
          {order.receiver.name}, {order.receiver.phone}
        </dd>
        <dt>Package</dt>
        <dd>
          {packageLabel[order.packageSize]}, {vehicleLabel(order.vehicleType).toLowerCase()}
        </dd>
        {order.notes && (
          <>
            <dt>Note</dt>
            <dd>{order.notes}</dd>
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
      {order.proofPhotoUrl && (
        <a href={order.proofPhotoUrl} target="_blank" rel="noreferrer">
          See the delivery photo
        </a>
      )}
    </section>
  );
}
