import { Schema, model, type HydratedDocument, type Types } from 'mongoose';
import {
  ORDER_STATUSES,
  PACKAGE_SIZES,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  ROLES,
  TRIP_EVENTS,
  VEHICLE_TYPES,
  type OrderStatus,
  type PackageSize,
  type Role,
  type TripEvent,
  type VehicleType,
} from '../constants';
import { geoPointSchema, type GeoPoint } from './User';

export interface Place {
  address: string;
  location: GeoPoint;
}

export interface IOrder {
  _id: Types.ObjectId;
  code: string;
  customer: Types.ObjectId;
  rider: Types.ObjectId | null;
  pickup: Place;
  dropoff: Place;
  packageSize: PackageSize;
  vehicleType: VehicleType;
  notes?: string;
  receiver: { name: string; phone: string };

  /** Road distance the price was calculated from. */
  distanceKm: number;
  durationMin: number;
  /** [lng, lat] pairs, pickup to drop-off. */
  route: [number, number][];
  /** [lng, lat] pairs, rider to pickup. Set when a rider accepts. */
  approachRoute: [number, number][];
  /** Distance actually ridden after pickup. For admin reference; does not change the price. */
  actualDistanceKm?: number;

  /** Rates are copied in so later price changes never alter an existing order. */
  price: { baseFee: number; perKm: number; minFare: number; total: number };

  // Snake case because the docs fix these two names for the later M-Pesa work.
  payment_method: (typeof PAYMENT_METHODS)[number];
  payment_status: (typeof PAYMENT_STATUSES)[number];
  paidAt?: Date;
  paidMarkedBy?: Types.ObjectId;
  refundedAt?: Date;
  cash?: { amount: number; collectedAt: Date; handedOverAt?: Date; handedOverMarkedBy?: Types.ObjectId };

  status: OrderStatus;
  timeline: { event: TripEvent; at: Date }[];
  searchStartedAt?: Date;
  offer: { rider: Types.ObjectId; expiresAt: Date } | null;
  declinedBy: Types.ObjectId[];
  acceptedAt?: Date;
  arrivedAtPickupAt?: Date;
  arrivedAtDropoffAt?: Date;
  deliveredAt?: Date;
  proofPhotoUrl?: string;
  cancellation?: { by: Role; reason: string; late: boolean; at: Date };
  ratingStars?: number;
  createdAt: Date;
  updatedAt: Date;
}
export type OrderDoc = HydratedDocument<IOrder>;

const placeSchema = new Schema<Place>(
  { address: { type: String, required: true }, location: { type: geoPointSchema, required: true } },
  { _id: false },
);
const userRef = { type: Schema.Types.ObjectId, ref: 'User' };
const sub = (definition: object) => new Schema(definition, { _id: false });

const orderSchema = new Schema<IOrder>(
  {
    code: { type: String, required: true, unique: true },
    customer: { ...userRef, required: true },
    rider: { ...userRef, default: null },
    pickup: { type: placeSchema, required: true },
    dropoff: { type: placeSchema, required: true },
    packageSize: { type: String, enum: PACKAGE_SIZES, required: true },
    vehicleType: { type: String, enum: VEHICLE_TYPES, required: true },
    notes: String,
    receiver: {
      type: sub({ name: { type: String, required: true }, phone: { type: String, required: true } }),
      required: true,
    },
    distanceKm: { type: Number, required: true },
    durationMin: { type: Number, required: true },
    route: { type: [[Number]], default: [] },
    approachRoute: { type: [[Number]], default: [] },
    actualDistanceKm: Number,
    price: {
      type: sub({
        baseFee: { type: Number, required: true },
        perKm: { type: Number, required: true },
        minFare: { type: Number, required: true },
        total: { type: Number, required: true },
      }),
      required: true,
    },
    payment_method: { type: String, enum: PAYMENT_METHODS, required: true },
    payment_status: { type: String, enum: PAYMENT_STATUSES, default: 'unpaid' },
    paidAt: Date,
    paidMarkedBy: userRef,
    refundedAt: Date,
    cash: {
      type: sub({
        amount: { type: Number, required: true },
        collectedAt: { type: Date, required: true },
        handedOverAt: Date,
        handedOverMarkedBy: userRef,
      }),
      default: undefined,
    },
    status: { type: String, enum: ORDER_STATUSES, required: true },
    timeline: {
      type: [sub({ event: { type: String, enum: TRIP_EVENTS, required: true }, at: { type: Date, required: true } })],
      default: [],
    },
    searchStartedAt: Date,
    offer: {
      type: sub({ rider: { ...userRef, required: true }, expiresAt: { type: Date, required: true } }),
      default: null,
    },
    declinedBy: { type: [Schema.Types.ObjectId], default: [] },
    acceptedAt: Date,
    arrivedAtPickupAt: Date,
    arrivedAtDropoffAt: Date,
    deliveredAt: Date,
    proofPhotoUrl: String,
    cancellation: {
      type: sub({
        by: { type: String, enum: ROLES, required: true },
        reason: { type: String, required: true },
        late: { type: Boolean, required: true },
        at: { type: Date, required: true },
      }),
      default: undefined,
    },
    ratingStars: Number,
  },
  { timestamps: true },
);

orderSchema.index({ customer: 1, createdAt: -1 });
orderSchema.index({ rider: 1, deliveredAt: -1 });
orderSchema.index({ status: 1, createdAt: -1 });
orderSchema.index({ payment_status: 1, payment_method: 1 });
orderSchema.index({ deliveredAt: -1 });

export const Order = model<IOrder>('Order', orderSchema);
