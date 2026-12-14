import type { OrderStatus } from './orders';

/** Sent to everyone involved in an order whenever it changes. */
export interface TripUpdate {
  orderId: string;
  status: OrderStatus;
  event?: OrderStatus | 'arrived_at_pickup' | 'arrived_at_dropoff';
  cancelledBy?: 'customer' | 'admin';
}

/** Sent to admins when a customer places an order. */
export interface NewOrderEvent {
  orderId: string;
  code: string;
  status: OrderStatus;
}
