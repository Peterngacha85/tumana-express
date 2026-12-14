import type { Types } from 'mongoose';
import { AFTER_PICKUP, ACTIVE_TRIP, FALLBACK_SPEED_KMH, type VehicleType } from '../constants';
import { haversineKm, pathKm, remainingOnRoute, type LngLat } from '../lib/geo';
import { HttpError } from '../lib/errors';
import { logger } from '../lib/logger';
import { LocationPoint, Order, User, type IOrder } from '../models';
import { emitToAdmins, emitToTrip, emitToUser } from '../realtime/events';
import { announceOrder } from './announce';
import { getRoute } from './routing';

export interface Fix {
  lat: number;
  lng: number;
  heading?: number;
  speed?: number;
}

const SPEED_WINDOW_MS = 3 * 60_000;
const MIN_USABLE_SPEED_KMH = 3;
const OFF_ROUTE_KM = 0.3;
const REROUTE_EVERY_MS = 30_000;
/** Roads are longer than straight lines; only used while no route is available. */
const ROAD_FACTOR = 1.3;

/** Average speed over the last few minutes, or the fallback when the rider has barely moved. */
async function averageSpeedKmh(orderId: Types.ObjectId, vehicleType: VehicleType, now: Date): Promise<number> {
  const points = await LocationPoint.find({
    order: orderId,
    recordedAt: { $gte: new Date(now.getTime() - SPEED_WINDOW_MS) },
  })
    .sort({ recordedAt: 1 })
    .lean();
  const first = points[0];
  const last = points.at(-1);
  if (first && last) {
    const hours = (last.recordedAt.getTime() - first.recordedAt.getTime()) / 3_600_000;
    // Under 30 s of data says more about GPS noise than about speed.
    if (hours > 30 / 3600) {
      const speed = pathKm(points.map((p): LngLat => [p.lng, p.lat])) / hours;
      if (speed >= MIN_USABLE_SPEED_KMH) return speed;
    }
  }
  return FALLBACK_SPEED_KMH[vehicleType];
}

const lastReroute = new Map<string, number>();

/** Recalculates the line for the current leg. Best effort: tracking carries on with the old line if it fails. */
async function reroute(order: IOrder, from: LngLat): Promise<void> {
  const key = String(order._id);
  if (Date.now() - (lastReroute.get(key) ?? 0) < REROUTE_EVERY_MS) return;
  lastReroute.set(key, Date.now());
  const afterPickup = AFTER_PICKUP.includes(order.status);
  try {
    const target = afterPickup ? order.dropoff : order.pickup;
    const { path } = await getRoute(from, target.location.coordinates);
    const leg = afterPickup ? 'route' : 'approachRoute';
    const saved = await Order.updateOne({ _id: order._id, status: order.status }, { $set: { [leg]: path } });
    if (saved.matchedCount === 0) return;
    const payload = { orderId: key, leg, path };
    emitToTrip(order._id, 'trip:route', payload);
    if (order.rider) emitToUser(order.rider, 'trip:route', payload);
  } catch (err) {
    logger.warn({ err, orderId: key }, 'reroute failed');
  }
}

export const forgetTrip = (orderId: Types.ObjectId) => void lastReroute.delete(String(orderId));

/** Handles one position report from a rider: stores it, moves the trip along, tells whoever may see it. */
export async function recordLocation(riderId: Types.ObjectId, fix: Fix): Promise<void> {
  const now = new Date();
  const here: LngLat = [fix.lng, fix.lat];
  const rider = await User.findOneAndUpdate(
    { _id: riderId, role: 'rider', status: 'active', 'rider.isOnline': true },
    { $set: { 'rider.location': { type: 'Point', coordinates: here }, 'rider.locationAt': now } },
    { returnDocument: 'after' },
  ).lean();
  if (!rider) throw new HttpError(409, 'NOT_ONLINE', 'Go online before sharing your location');

  let order: IOrder | null = rider.rider!.activeOrder
    ? await Order.findOne({ _id: rider.rider!.activeOrder, rider: riderId, status: { $in: ACTIVE_TRIP } }).lean()
    : null;

  await LocationPoint.create({ ...fix, rider: riderId, order: order?._id ?? null, recordedAt: now });

  const position = { ...fix, at: now };
  emitToAdmins('rider:location', {
    riderId: String(riderId),
    name: rider.name,
    vehicleType: rider.rider!.vehicleType,
    orderId: order ? String(order._id) : null,
    ...position,
  });
  if (!order) return;

  order = await advanceByMovement(order, here, now);

  const afterPickup = AFTER_PICKUP.includes(order.status);
  const target = (afterPickup ? order.dropoff : order.pickup).location.coordinates;
  const progress = remainingOnRoute(afterPickup ? order.route : order.approachRoute, here);
  const onRoute = progress !== null && progress.offRouteKm <= OFF_ROUTE_KM;
  if (!onRoute) void reroute(order, here);

  const remainingKm = onRoute ? progress.remainingKm : haversineKm(here, target) * ROAD_FACTOR;
  const speed = await averageSpeedKmh(order._id, order.vehicleType, now);
  emitToTrip(order._id, 'trip:location', {
    orderId: String(order._id),
    ...position,
    remainingKm: Math.round(remainingKm * 100) / 100,
    etaSeconds: Math.round((remainingKm / speed) * 3600),
  });
}

/** The rider has no button for "heading to pickup" or "on the way", so moving triggers them. */
async function advanceByMovement(order: IOrder, here: LngLat, now: Date): Promise<IOrder> {
  const next =
    order.status === 'accepted'
      ? ('heading_to_pickup' as const)
      : order.status === 'picked_up' && haversineKm(here, order.pickup.location.coordinates) > 0.05
        ? ('on_the_way' as const)
        : null;
  if (!next) return order;
  const updated = await Order.findOneAndUpdate(
    { _id: order._id, status: order.status },
    { $set: { status: next }, $push: { timeline: { event: next, at: now } } },
    { returnDocument: 'after' },
  ).lean();
  if (!updated) return order;
  announceOrder(updated);
  return updated;
}

/** Distance ridden between pickup and delivery, from the recorded points. */
export async function riddenKm(order: IOrder): Promise<number> {
  const pickedUpAt = order.timeline.find((t) => t.event === 'picked_up')?.at;
  const points = await LocationPoint.find({ order: order._id, ...(pickedUpAt && { recordedAt: { $gte: pickedUpAt } }) })
    .sort({ recordedAt: 1 })
    .lean();
  return Math.round(pathKm(points.map((p): LngLat => [p.lng, p.lat])) * 100) / 100;
}
