import { statusLabel, type OrderStatus } from '../lib/orders';
import { Badge } from './Badge';

const tone = (status: OrderStatus) =>
  status === 'cancelled' || status === 'no_rider_found' ? 'bad' : status === 'delivered' ? 'neutral' : 'good';

export const StatusBadge = ({ status }: { status: OrderStatus }) => <Badge tone={tone(status)}>{statusLabel[status]}</Badge>;
