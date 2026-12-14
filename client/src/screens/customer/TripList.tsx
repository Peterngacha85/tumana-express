import { Link } from 'react-router';
import { StatusBadge } from '../../components/StatusBadge';
import { formatDate, formatMoney } from '../../lib/format';
import { isFinished, type OrderSummary } from '../../lib/orders';

export function TripList({ orders }: { orders: OrderSummary[] }) {
  return (
    <ul className="rows">
      {orders.map((order) => (
        <li key={order.id}>
          <Link to={`/trips/${order.id}`} className="trip-row">
            <span className="row-title">
              <StatusBadge status={order.status} />
              <span className="muted">{formatDate(order.createdAt)}</span>
            </span>
            <span className="trip-places">
              {order.pickup} <span className="muted">to</span> {order.dropoff}
            </span>
            <span className="trip-end">
              <strong>{formatMoney(order.total)}</strong>
              {!isFinished(order.status) && <span className="follow">Follow</span>}
              {order.status === 'delivered' && order.ratingStars === null && <span className="follow">Rate rider</span>}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
