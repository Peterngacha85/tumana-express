import type { VehicleType } from './api';
import { formatMoney } from './format';

export type PackageSize = 'small' | 'medium' | 'large';
/** [longitude, latitude], the order the server and GeoJSON use. */
export type Path = [number, number][];

export interface Place {
  address: string;
  lat: number;
  lng: number;
}

export type OrderStatus =
  | 'awaiting_payment'
  | 'searching'
  | 'accepted'
  | 'heading_to_pickup'
  | 'picked_up'
  | 'on_the_way'
  | 'delivered'
  | 'cancelled'
  | 'no_rider_found';

export interface Price {
  baseFee: number;
  perKm: number;
  minFare: number;
  total: number;
}

type PaymentMethod = 'cash_on_delivery' | 'prepaid_manual' | 'mpesa';

export interface Estimate {
  vehicleType: VehicleType;
  distanceKm: number;
  durationMin: number;
  route: Path;
  price: Price;
  payment_method: PaymentMethod;
  prepayment: { message: string; phone: string | null } | null;
}

export interface Order {
  id: string;
  code: string;
  status: OrderStatus;
  pickup: Place;
  dropoff: Place;
  packageSize: PackageSize;
  vehicleType: VehicleType;
  notes: string | null;
  distanceKm: number;
  price: Price;
  payment_method: PaymentMethod;
  payment_status: 'unpaid' | 'paid' | 'cod_collected';
  timeline: { event: OrderStatus | 'arrived_at_pickup' | 'arrived_at_dropoff'; at: string }[];
  cancellation: { by: 'customer' | 'admin'; reason: string; late: boolean; at: string } | null;
  createdAt: string;
  deliveredAt: string | null;
  receiver: { name: string; phone: string };
  route: Path;
  approachRoute: Path;
  proofPhotoUrl: string | null;
  ratingStars: number | null;
  rider: {
    name: string;
    photoUrl: string | null;
    vehicleType: VehicleType | null;
    rating: { average: number | null; count: number };
    deliveryCount: number;
    phone: string | null;
  } | null;
}

export interface OrderSummary {
  id: string;
  code: string;
  status: OrderStatus;
  pickup: string;
  dropoff: string;
  total: number;
  createdAt: string;
  ratingStars: number | null;
}

export interface OrderPage {
  orders: OrderSummary[];
  page: number;
  total: number;
}

export const statusLabel: Record<OrderStatus, string> = {
  awaiting_payment: 'Waiting for payment',
  searching: 'Finding a rider',
  accepted: 'Rider found',
  heading_to_pickup: 'Heading to pickup',
  picked_up: 'Picked up',
  on_the_way: 'On the way',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  no_rider_found: 'No rider found',
};

export const hasRider = (s: OrderStatus) => ['accepted', 'heading_to_pickup', 'picked_up', 'on_the_way'].includes(s);
export const isPickedUp = (s: OrderStatus) => ['picked_up', 'on_the_way'].includes(s);
export const isFinished = (s: OrderStatus) => ['delivered', 'cancelled'].includes(s);
export const canCancel = (s: OrderStatus) => !isFinished(s) && !isPickedUp(s);

/** The server refuses anything longer on foot. */
export const FOOT_MAX_KM = 5;

export const packageLabel: Record<PackageSize, string> = { small: 'Small', medium: 'Medium', large: 'Large' };

/** How the price was worked out. */
export function priceNote({ price, distanceKm }: Pick<Order, 'price' | 'distanceKm'>): string {
  const { baseFee, perKm, minFare } = price;
  if (baseFee + perKm * distanceKm < minFare) return 'Minimum fare';
  return `${formatMoney(baseFee)} + ${distanceKm.toFixed(2)} km × ${formatMoney(perKm)}`;
}

/** wa.me wants the number without the plus. */
export const whatsAppUrl = (phone: string) => `https://wa.me/${phone.replace('+', '')}`;
