export const ROLES = ['customer', 'rider', 'admin'] as const;
export type Role = (typeof ROLES)[number];

export const USER_STATUSES = ['pending_approval', 'active', 'suspended'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const VEHICLE_TYPES = ['foot', 'motorcycle', 'car'] as const;
export type VehicleType = (typeof VEHICLE_TYPES)[number];

export const PACKAGE_SIZES = ['small', 'medium', 'large'] as const;
export type PackageSize = (typeof PACKAGE_SIZES)[number];

export const SUGGESTED_VEHICLE: Record<PackageSize, VehicleType> = {
  small: 'foot',
  medium: 'motorcycle',
  large: 'car',
};

/**
 * `awaiting_payment` is an addition to the documented list: a long-distance order sits there,
 * undispatched, until an admin marks it paid.
 */
export const ORDER_STATUSES = [
  'awaiting_payment',
  'searching',
  'accepted',
  'heading_to_pickup',
  'picked_up',
  'on_the_way',
  'delivered',
  'cancelled',
  'no_rider_found',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const BEFORE_PICKUP: OrderStatus[] = ['awaiting_payment', 'searching', 'accepted', 'heading_to_pickup'];
/** A rider is assigned and the trip is running. */
export const ACTIVE_TRIP: OrderStatus[] = ['accepted', 'heading_to_pickup', 'picked_up', 'on_the_way'];
export const AFTER_PICKUP: OrderStatus[] = ['picked_up', 'on_the_way'];

export const PAYMENT_METHODS = ['cash_on_delivery', 'prepaid_manual', 'mpesa'] as const;
export const PAYMENT_STATUSES = ['unpaid', 'paid', 'cod_collected'] as const;

export const TRIP_EVENTS = [...ORDER_STATUSES, 'arrived_at_pickup', 'arrived_at_dropoff'] as const;
export type TripEvent = (typeof TRIP_EVENTS)[number];

export const OFFER_SECONDS = 30;
/** For a rider who first has to pick up and unlock the phone. */
export const PUSH_OFFER_SECONDS = 60;
/** Give up with `no_rider_found` after looking for this long. */
export const SEARCH_SECONDS = 180;
/** Riders further than this from the pickup are not offered the job. */
export const SEARCH_RADIUS_KM = 15;
/** Idle riders report every 30 s; after this long without a fix they are not offered jobs. */
export const LOCATION_FRESH_SECONDS = 120;
/**
 * A locked phone sends no position. Riders with notifications on are still asked, after everyone who is
 * live, as long as their last position is not older than this.
 */
export const PUSH_LOCATION_SECONDS = 30 * 60;
export const LOCATION_HISTORY_DAYS = 30;
export const FREE_CANCEL_SECONDS = 120;
/** Longest road distance a rider on foot is asked to cover. */
export const FOOT_MAX_KM = 5;

/** Used for ETA when there is no usable recent speed. */
export const FALLBACK_SPEED_KMH: Record<VehicleType, number> = { foot: 5, motorcycle: 25, car: 25 };
