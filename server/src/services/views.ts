import { ACTIVE_TRIP } from '../constants';
import type { IOrder, IUser, Place } from '../models';

// What each role is allowed to see. Anything not listed here never leaves the server.

const place = (p: Place) => ({ address: p.address, lng: p.location.coordinates[0], lat: p.location.coordinates[1] });

export const ratingOf = (rider: IUser['rider']) => ({
  /** null means "New rider". */
  average: rider?.ratingCount ? Math.round((rider.ratingSum / rider.ratingCount) * 10) / 10 : null,
  count: rider?.ratingCount ?? 0,
});

export function userView(user: IUser) {
  return {
    id: String(user._id),
    role: user.role,
    status: user.status,
    name: user.name,
    email: user.email,
    phone: user.phone ?? null,
    photoUrl: user.photoUrl ?? null,
    createdAt: user.createdAt,
    ...(user.role === 'rider' && {
      rider: {
        vehicleType: user.rider?.vehicleType ?? null,
        rejectionReason: user.rider?.rejectionReason ?? null,
        isOnline: user.rider?.isOnline ?? false,
        rating: ratingOf(user.rider),
        deliveryCount: user.rider?.deliveryCount ?? 0,
        activeOrderId: user.rider?.activeOrder ? String(user.rider.activeOrder) : null,
      },
    }),
  };
}

const base = (order: IOrder) => ({
  id: String(order._id),
  code: order.code,
  status: order.status,
  pickup: place(order.pickup),
  dropoff: place(order.dropoff),
  packageSize: order.packageSize,
  vehicleType: order.vehicleType,
  notes: order.notes ?? null,
  distanceKm: order.distanceKm,
  price: order.price,
  payment_method: order.payment_method,
  payment_status: order.payment_status,
  timeline: order.timeline,
  cancellation: order.cancellation ?? null,
  createdAt: order.createdAt,
  deliveredAt: order.deliveredAt ?? null,
});

const isRunning = (order: IOrder) => ACTIVE_TRIP.includes(order.status);

/** The planned route is included; the rider's recorded path never is. */
export function customerOrderView(order: IOrder, rider: IUser | null) {
  return {
    ...base(order),
    receiver: order.receiver,
    durationMin: order.durationMin,
    route: order.route,
    approachRoute: isRunning(order) ? order.approachRoute : [],
    proofPhotoUrl: order.proofPhotoUrl ?? null,
    ratingStars: order.ratingStars ?? null,
    rider: rider && {
      name: rider.name,
      photoUrl: rider.photoUrl ?? null,
      vehicleType: rider.rider?.vehicleType ?? null,
      rating: ratingOf(rider.rider),
      deliveryCount: rider.rider?.deliveryCount ?? 0,
      phone: isRunning(order) ? (rider.phone ?? null) : null,
    },
  };
}

export function riderOrderView(order: IOrder, customer: IUser | null) {
  return {
    ...base(order),
    receiver: isRunning(order) ? order.receiver : { name: order.receiver.name, phone: null },
    durationMin: order.durationMin,
    route: order.route,
    approachRoute: order.approachRoute,
    arrivedAtPickupAt: order.arrivedAtPickupAt ?? null,
    arrivedAtDropoffAt: order.arrivedAtDropoffAt ?? null,
    proofPhotoUrl: order.proofPhotoUrl ?? null,
    cash: order.cash ? { amount: order.cash.amount, collectedAt: order.cash.collectedAt } : null,
    customer: customer && { name: customer.name, phone: isRunning(order) ? (customer.phone ?? null) : null },
  };
}

/** Incoming job card: enough to decide, no personal contact details before accepting. */
export const jobCardView = (order: IOrder, expiresAt: Date) => ({
  orderId: String(order._id),
  code: order.code,
  pickup: place(order.pickup),
  dropoff: place(order.dropoff),
  distanceKm: order.distanceKm,
  price: order.price.total,
  packageSize: order.packageSize,
  notes: order.notes ?? null,
  payment_method: order.payment_method,
  expiresAt,
  /** For the countdown: a phone's own clock can be wrong. */
  secondsLeft: Math.max(0, (expiresAt.getTime() - Date.now()) / 1000),
});

const person = (user: IUser | null) =>
  user && { id: String(user._id), name: user.name, phone: user.phone ?? null, email: user.email };

export function adminOrderView(order: IOrder, customer: IUser | null, rider: IUser | null) {
  return {
    ...base(order),
    receiver: order.receiver,
    durationMin: order.durationMin,
    actualDistanceKm: order.actualDistanceKm ?? null,
    customer: person(customer),
    rider: person(rider),
    paidAt: order.paidAt ?? null,
    refundedAt: order.refundedAt ?? null,
    cash: order.cash ?? null,
    proofPhotoUrl: order.proofPhotoUrl ?? null,
    ratingStars: order.ratingStars ?? null,
  };
}
