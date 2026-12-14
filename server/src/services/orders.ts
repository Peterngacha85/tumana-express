import { randomInt } from 'node:crypto';
import type { Types } from 'mongoose';
import {
  ACTIVE_TRIP,
  BEFORE_PICKUP,
  FOOT_MAX_KM,
  FREE_CANCEL_SECONDS,
  type OrderStatus,
  type PackageSize,
  type Role,
  type VehicleType,
} from '../constants';
import { conflict, HttpError, isDuplicateKey, notFound } from '../lib/errors';
import { haversineKm, type LngLat } from '../lib/geo';
import { logger } from '../lib/logger';
import { Order, Rating, User, type IOrder, type IUser } from '../models';
import { closeTripRoom, emitToTrip, emitToUser } from '../realtime/events';
import { announceNewOrder, announceOrder, announcePaid } from './announce';
import { clearRiderOffer, dispatchOrder } from './dispatch';
import { calculatePrice, paymentMethodFor } from './pricing';
import { getRoute } from './routing';
import { getSettings } from './settings';
import { forgetTrip, riddenKm } from './tracking';

export interface PlaceInput {
  address: string;
  lat: number;
  lng: number;
}

const toPlace = (p: PlaceInput) => ({
  address: p.address,
  location: { type: 'Point' as const, coordinates: [p.lng, p.lat] as LngLat },
});

/** Works out distance, price and payment method. Used for the estimate and again when the order is confirmed. */
export async function quote(pickup: PlaceInput, dropoff: PlaceInput, vehicleType: VehicleType) {
  const from: LngLat = [pickup.lng, pickup.lat];
  const to: LngLat = [dropoff.lng, dropoff.lat];
  if (haversineKm(from, to) < 0.02) {
    throw new HttpError(400, 'SAME_PLACE', 'Pickup and drop-off are the same place');
  }
  const [route, settings] = await Promise.all([getRoute(from, to), getSettings()]);
  if (vehicleType === 'foot' && route.distanceKm > FOOT_MAX_KM) {
    throw new HttpError(400, 'TOO_FAR_ON_FOOT', `On foot is for up to ${FOOT_MAX_KM} km. Choose a motorcycle or car.`);
  }
  return {
    route,
    settings,
    price: calculatePrice(settings, vehicleType, route.distanceKm),
    paymentMethod: paymentMethodFor(settings, route.distanceKm),
  };
}

export interface NewOrder {
  pickup: PlaceInput;
  dropoff: PlaceInput;
  packageSize: PackageSize;
  vehicleType: VehicleType;
  notes?: string;
  receiver: { name: string; phone: string };
  quotedTotal: number;
}

// No 0/O or 1/I, so codes survive being read out over the phone.
const CODE_CHARS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const newCode = () => `TX-${Array.from({ length: 6 }, () => CODE_CHARS[randomInt(CODE_CHARS.length)]).join('')}`;

export async function createOrder(customerId: Types.ObjectId, input: NewOrder): Promise<IOrder> {
  const { route, price, paymentMethod } = await quote(input.pickup, input.dropoff, input.vehicleType);
  if (price.total !== input.quotedTotal) {
    throw conflict('PRICE_CHANGED', 'The price has changed. Please check it and confirm again.', { total: price.total });
  }

  const now = new Date();
  const status: OrderStatus = paymentMethod === 'prepaid_manual' ? 'awaiting_payment' : 'searching';
  const fields = {
    customer: customerId,
    pickup: toPlace(input.pickup),
    dropoff: toPlace(input.dropoff),
    packageSize: input.packageSize,
    vehicleType: input.vehicleType,
    notes: input.notes,
    receiver: input.receiver,
    distanceKm: route.distanceKm,
    durationMin: route.durationMin,
    route: route.path,
    price,
    payment_method: paymentMethod,
    status,
    timeline: [{ event: status, at: now }],
    ...(status === 'searching' && { searchStartedAt: now }),
  };

  for (let attempt = 1; ; attempt++) {
    try {
      const order = (await Order.create({ ...fields, code: newCode() })).toObject();
      announceOrder(order);
      announceNewOrder(order);
      if (status === 'searching') {
        // The order is saved; if this first attempt fails, the dispatcher picks it up seconds later.
        await dispatchOrder(order._id).catch((err) => logger.error({ err }, 'first dispatch failed'));
      }
      return order;
    } catch (err) {
      if (!isDuplicateKey(err) || attempt === 5) throw err;
    }
  }
}

/** Puts an order (back) into the search: after payment, or when the customer tries again. */
async function startSearch(filter: object, extra: object = {}): Promise<IOrder | null> {
  const now = new Date();
  const order = await Order.findOneAndUpdate(
    filter,
    {
      $set: { status: 'searching', searchStartedAt: now, offer: null, declinedBy: [], ...extra },
      $push: { timeline: { event: 'searching', at: now } },
    },
    { returnDocument: 'after' },
  ).lean();
  if (!order) return null;
  announceOrder(order);
  await dispatchOrder(order._id);
  return order;
}

export async function retrySearch(orderId: string, customerId: Types.ObjectId): Promise<IOrder> {
  const order = await startSearch({ _id: orderId, customer: customerId, status: 'no_rider_found' });
  if (!order) throw conflict('INVALID_STATUS', 'This order cannot be searched again');
  return order;
}

export async function markPaid(orderId: string, adminId: Types.ObjectId): Promise<IOrder> {
  const order = await startSearch(
    { _id: orderId, status: 'awaiting_payment', payment_method: 'prepaid_manual', payment_status: 'unpaid' },
    { payment_status: 'paid', paidAt: new Date(), paidMarkedBy: adminId },
  );
  if (!order) throw conflict('INVALID_STATUS', 'This order is not waiting for payment');
  announcePaid(order);
  return order;
}

export async function cancelOrder(orderId: string, by: IUser, reason: string): Promise<IOrder> {
  const isAdmin = by.role === 'admin';
  const owner = isAdmin ? {} : { customer: by._id };
  const current = await Order.findOne({ _id: orderId, ...owner }).lean();
  if (!current) throw notFound('Order');

  const now = new Date();
  const allowed: OrderStatus[] = [...(isAdmin ? [...BEFORE_PICKUP, ...ACTIVE_TRIP] : BEFORE_PICKUP), 'no_rider_found'];
  const late = !!current.acceptedAt && now.getTime() - current.acceptedAt.getTime() > FREE_CANCEL_SECONDS * 1000;
  const cancellation = { by: by.role as Role, reason, late, at: now };
  const cancelled = { event: 'cancelled' as const, at: now };
  const before = await Order.findOneAndUpdate(
    { _id: orderId, ...owner, status: { $in: allowed } },
    {
      $set: { status: 'cancelled', offer: null, cancellation },
      $push: { timeline: cancelled },
    },
    { returnDocument: 'before' },
  ).lean();
  if (!before) {
    throw conflict(
      'INVALID_STATUS',
      isAdmin ? 'This order is already finished' : 'This order can no longer be cancelled. Please call us.',
    );
  }

  if (before.offer) {
    await clearRiderOffer(before.offer.rider, before._id);
    emitToUser(before.offer.rider, 'job:offer_closed', { orderId });
  }
  if (before.rider) {
    await User.updateOne(
      { _id: before.rider, 'rider.activeOrder': before._id },
      { $set: { 'rider.activeOrder': null } },
    );
  }
  const order = { ...before, status: 'cancelled' as const, cancellation, timeline: [...before.timeline, cancelled] };
  finishTrip(order);
  return order;
}

function finishTrip(order: IOrder) {
  announceOrder(order);
  closeTripRoom(order._id);
  forgetTrip(order._id);
}

export async function acceptOffer(orderId: string, riderId: Types.ObjectId): Promise<IOrder> {
  const now = new Date();
  const gone = () => conflict('OFFER_GONE', 'This job is no longer available');

  // Mark the rider busy first, so two accepts can never both succeed.
  const rider = await User.findOneAndUpdate(
    {
      _id: riderId,
      status: 'active',
      'rider.isOnline': true,
      'rider.activeOrder': null,
      'rider.offer.order': orderId,
    },
    { $set: { 'rider.activeOrder': orderId, 'rider.offer': null } },
    { returnDocument: 'after' },
  ).lean();
  if (!rider) {
    // Accepted a moment ago, in another tab or because a slow connection sent it twice: that is fine.
    const mine = await Order.findOne({ _id: orderId, rider: riderId, status: { $in: ACTIVE_TRIP } }).lean();
    if (mine) return mine;
    throw gone();
  }

  const order = await Order.findOneAndUpdate(
    { _id: orderId, status: 'searching', 'offer.rider': riderId, 'offer.expiresAt': { $gt: now } },
    {
      $set: { status: 'accepted', rider: riderId, offer: null, acceptedAt: now },
      $push: { timeline: { event: 'accepted', at: now } },
    },
    { returnDocument: 'after' },
  ).lean();
  if (!order) {
    await User.updateOne({ _id: riderId, 'rider.activeOrder': orderId }, { $set: { 'rider.activeOrder': null } });
    throw gone();
  }

  announceOrder(order);
  if (rider.rider?.location) void loadApproachRoute(order, rider.rider.location.coordinates);
  return order;
}

/** Line from rider to pickup. Fetched after replying, so accepting stays instant. */
async function loadApproachRoute(order: IOrder, from: LngLat) {
  try {
    const { path } = await getRoute(from, order.pickup.location.coordinates);
    await Order.updateOne({ _id: order._id }, { $set: { approachRoute: path } });
    const payload = { orderId: String(order._id), leg: 'approachRoute', path };
    emitToTrip(order._id, 'trip:route', payload);
    emitToUser(order.rider!, 'trip:route', payload);
  } catch (err) {
    logger.warn({ err, orderId: String(order._id) }, 'approach route failed');
  }
}

export type RiderStep = 'arrived_at_pickup' | 'picked_up' | 'arrived_at_dropoff' | 'delivered';

/** The rider's four buttons. Each only works after the one before it. */
export async function riderStep(
  orderId: string,
  riderId: Types.ObjectId,
  step: RiderStep,
  cashCollected?: number,
): Promise<IOrder> {
  const order = await Order.findOne({ _id: orderId, rider: riderId }).lean();
  if (!order) throw notFound('Job');
  const now = new Date();
  const events: IOrder['timeline'] = [];
  const set: Partial<IOrder> = {};
  const wrongStep = () => conflict('INVALID_STEP', 'That step is not available right now');

  switch (step) {
    case 'arrived_at_pickup':
      if (!['accepted', 'heading_to_pickup'].includes(order.status) || order.arrivedAtPickupAt) throw wrongStep();
      if (order.status === 'accepted') events.push({ event: 'heading_to_pickup', at: now });
      events.push({ event: step, at: now });
      Object.assign(set, { status: 'heading_to_pickup', arrivedAtPickupAt: now });
      break;

    case 'picked_up':
      if (order.status !== 'heading_to_pickup' || !order.arrivedAtPickupAt) throw wrongStep();
      events.push({ event: step, at: now });
      set.status = 'picked_up';
      break;

    case 'arrived_at_dropoff':
      if (!['picked_up', 'on_the_way'].includes(order.status) || order.arrivedAtDropoffAt) throw wrongStep();
      if (order.status === 'picked_up') events.push({ event: 'on_the_way', at: now });
      events.push({ event: step, at: now });
      Object.assign(set, { status: 'on_the_way', arrivedAtDropoffAt: now });
      break;

    case 'delivered':
      if (order.status !== 'on_the_way' || !order.arrivedAtDropoffAt) throw wrongStep();
      if (!order.proofPhotoUrl) throw conflict('PROOF_REQUIRED', 'Upload a proof-of-delivery photo first');
      if (order.payment_method === 'cash_on_delivery') {
        if (cashCollected === undefined) throw new HttpError(400, 'CASH_REQUIRED', 'Enter the cash you collected');
        set.cash = { amount: cashCollected, collectedAt: now };
        set.payment_status = 'cod_collected';
      }
      events.push({ event: step, at: now });
      Object.assign(set, { status: 'delivered', deliveredAt: now, actualDistanceKm: await riddenKm(order) });
      break;
  }

  const updated = await Order.findOneAndUpdate(
    // Matching on the timeline length as well stops a double tap from recording a step twice.
    { _id: orderId, rider: riderId, status: order.status, timeline: { $size: order.timeline.length } },
    { $set: set, $push: { timeline: { $each: events } } },
    { returnDocument: 'after' },
  ).lean();
  if (!updated) throw conflict('INVALID_STEP', 'The job just changed. Please try again.');

  if (step === 'delivered') {
    await User.updateOne(
      { _id: riderId },
      { $set: { 'rider.activeOrder': null }, $inc: { 'rider.deliveryCount': 1 } },
    );
    finishTrip(updated);
  } else {
    announceOrder(updated);
  }
  return updated;
}

export async function rateOrder(orderId: string, customerId: Types.ObjectId, stars: number, comment?: string) {
  const order = await Order.findOne({ _id: orderId, customer: customerId }).lean();
  if (!order) throw notFound('Order');
  if (order.status !== 'delivered' || !order.rider) {
    throw conflict('INVALID_STATUS', 'You can rate the rider after delivery');
  }
  try {
    await Rating.create({ order: order._id, rider: order.rider, customer: customerId, stars, comment });
  } catch (err) {
    if (isDuplicateKey(err)) throw conflict('ALREADY_RATED', 'You have already rated this delivery');
    throw err;
  }
  await Promise.all([
    Order.updateOne({ _id: order._id }, { $set: { ratingStars: stars } }),
    User.updateOne({ _id: order.rider }, { $inc: { 'rider.ratingSum': stars, 'rider.ratingCount': 1 } }),
  ]);
}
