import type { Types } from 'mongoose';
import {
  ACTIVE_TRIP,
  LOCATION_FRESH_SECONDS,
  OFFER_SECONDS,
  PUSH_LOCATION_SECONDS,
  PUSH_OFFER_SECONDS,
  SEARCH_RADIUS_KM,
  SEARCH_SECONDS,
} from '../constants';
import { logger } from '../lib/logger';
import { Order, User } from '../models';
import { closeTripRoom, emitToUser } from '../realtime/events';
import { announceOffer, announceOrder } from './announce';
import { usersWithPush } from './push';

// Dispatch state lives in MongoDB, not in timers, so a server restart never loses a search or an offer.
// Every step is a conditional update: when two things happen at once, exactly one of them wins.

const offerIsFree = (now: Date) => [{ 'rider.offer': null }, { 'rider.offer.expiresAt': { $lte: now } }];

/** Offers a searching order to the nearest free rider. Does nothing if there is none, or an offer is already out. */
export async function dispatchOrder(orderId: Types.ObjectId): Promise<void> {
  const order = await Order.findOne({ _id: orderId, status: 'searching', offer: null }).lean();
  if (!order) return;

  const now = new Date();
  const availableSince = (seconds: number) => ({
    role: 'rider' as const,
    status: 'active' as const,
    'rider.isOnline': true,
    'rider.vehicleType': order.vehicleType,
    'rider.activeOrder': null,
    'rider.locationAt': { $gte: new Date(now.getTime() - seconds * 1000) },
    $or: offerIsFree(now),
  });
  const nearestOf = (available: object, only?: Types.ObjectId[]) =>
    User.find({
      ...available,
      _id: { $nin: order.declinedBy, ...(only && { $in: only }) },
      'rider.location': {
        $near: { $geometry: order.pickup.location, $maxDistance: SEARCH_RADIUS_KM * 1000 },
      },
    })
      .limit(5)
      .select('_id')
      .lean();

  let available = availableSince(LOCATION_FRESH_SECONDS);
  let offerSeconds = OFFER_SECONDS;
  let nearest = await nearestOf(available);
  if (nearest.length === 0) {
    available = availableSince(PUSH_LOCATION_SECONDS);
    offerSeconds = PUSH_OFFER_SECONDS;
    nearest = await nearestOf(available, await usersWithPush());
  }

  for (const { _id: riderId } of nearest) {
    const expiresAt = new Date(Date.now() + offerSeconds * 1000);
    const claimed = await User.updateOne(
      { ...available, _id: riderId },
      { $set: { 'rider.offer': { order: order._id, expiresAt } } },
    );
    if (claimed.modifiedCount === 0) continue; // another order got this rider first

    const offered = await Order.updateOne(
      { _id: order._id, status: 'searching', offer: null },
      { $set: { offer: { rider: riderId, expiresAt } } },
    );
    if (offered.modifiedCount === 0) {
      await clearRiderOffer(riderId, order._id); // cancelled or already offered meanwhile
      return;
    }
    announceOffer(order, riderId, expiresAt);
    return;
  }
}

export async function clearRiderOffer(riderId: Types.ObjectId, orderId: Types.ObjectId): Promise<void> {
  await User.updateOne({ _id: riderId, 'rider.offer.order': orderId }, { $set: { 'rider.offer': null } });
}

/** Rider said no, ran out of time or went offline: never ask them again in this search, then try the next one. */
export async function declineOffer(orderId: Types.ObjectId, riderId: Types.ObjectId): Promise<boolean> {
  const result = await Order.updateOne(
    { _id: orderId, status: 'searching', 'offer.rider': riderId },
    { $set: { offer: null }, $addToSet: { declinedBy: riderId } },
  );
  await clearRiderOffer(riderId, orderId);
  if (result.modifiedCount === 0) return false;
  emitToUser(riderId, 'job:offer_closed', { orderId: String(orderId) });
  await dispatchOrder(orderId);
  return true;
}

/** One pass over all running searches: expire offers, give up on old searches, retry the rest. */
export async function sweepSearches(now = new Date()): Promise<void> {
  const expired = await Order.find({ status: 'searching', 'offer.expiresAt': { $lte: now } })
    .select('offer')
    .lean();
  for (const order of expired) await declineOffer(order._id, order.offer!.rider);

  const cutoff = new Date(now.getTime() - SEARCH_SECONDS * 1000);
  const waiting = await Order.find({ status: 'searching', offer: null }).select('searchStartedAt').lean();
  for (const { _id, searchStartedAt } of waiting) {
    if (searchStartedAt && searchStartedAt > cutoff) {
      await dispatchOrder(_id);
      continue;
    }
    const given = await Order.findOneAndUpdate(
      { _id, status: 'searching', offer: null },
      { $set: { status: 'no_rider_found' }, $push: { timeline: { event: 'no_rider_found', at: now } } },
      { returnDocument: 'after' },
    ).lean();
    if (given) {
      announceOrder(given);
      closeTripRoom(_id);
    }
  }
}

/** Frees riders left marked busy if the server died halfway through finishing a trip. Runs once at start-up. */
export async function reconcileRiders(): Promise<void> {
  const busy = await User.find({ role: 'rider', 'rider.activeOrder': { $ne: null } }).select('rider.activeOrder').lean();
  for (const { _id, rider } of busy) {
    const running = await Order.exists({ _id: rider!.activeOrder!, rider: _id, status: { $in: ACTIVE_TRIP } });
    if (!running) await User.updateOne({ _id }, { $set: { 'rider.activeOrder': null } });
  }
}

export function startDispatcher(intervalMs = 3000): () => void {
  let running = false;
  const timer = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await sweepSearches();
    } catch (err) {
      logger.error({ err }, 'dispatch sweep failed');
    } finally {
      running = false;
    }
  }, intervalMs);
  return () => clearInterval(timer);
}
