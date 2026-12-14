import type { VehicleType } from './api';
import type { Order } from './orders';

interface Person {
  id: string;
  name: string;
  phone: string | null;
  email: string;
}

/** An order as the admin sees it, without the route. */
export interface AdminOrder extends Omit<Order, 'route' | 'approachRoute' | 'rider'> {
  customer: Person | null;
  rider: Person | null;
  actualDistanceKm: number | null;
  paidAt: string | null;
  refundedAt: string | null;
  cash: { amount: number; collectedAt: string; handedOverAt?: string } | null;
}

export interface AdminOrderPage {
  orders: AdminOrder[];
  page: number;
  total: number;
}

/** Cash one rider still has to hand over. */
export interface RiderCash {
  id: string;
  name: string;
  phone: string | null;
  total: number;
  deliveries: { id: string; code: string; amount: number; price: number; deliveredAt: string }[];
}

export interface AppSettings {
  pricing: Record<VehicleType, { baseFee: number; perKm: number }>;
  minFare: number;
  codMaxKm: number;
  adminPhone: string;
}
