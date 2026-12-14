import type { User } from './api';
import type { Order, PackageSize, Place } from './orders';

/** A job as the rider sees it. Phone numbers are only there while the job is running. */
export interface Job extends Omit<Order, 'receiver' | 'rider' | 'ratingStars'> {
  receiver: { name: string; phone: string | null };
  customer: { name: string; phone: string | null } | null;
  arrivedAtPickupAt: string | null;
  arrivedAtDropoffAt: string | null;
  cash: { amount: number; collectedAt: string } | null;
}

export interface Offer {
  orderId: string;
  code: string;
  pickup: Place;
  dropoff: Place;
  distanceKm: number;
  price: number;
  packageSize: PackageSize;
  notes: string | null;
  payment_method: Order['payment_method'];
  secondsLeft: number;
}

export interface RiderHomeData {
  user: User;
  today: { earnings: number; deliveries: number };
  offer: Offer | null;
  activeJob: Job | null;
  supportPhone: string | null;
}

export interface EarningsPage {
  deliveries: { id: string; code: string; amount: number; deliveredAt: string; pickup: string; dropoff: string }[];
  totalAmount: number;
  total: number;
  page: number;
}
