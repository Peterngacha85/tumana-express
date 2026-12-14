import { Schema, model, type HydratedDocument, type Types } from 'mongoose';
import { ROLES, USER_STATUSES, VEHICLE_TYPES, type Role, type UserStatus, type VehicleType } from '../constants';

export interface GeoPoint {
  type: 'Point';
  /** GeoJSON order: [longitude, latitude] */
  coordinates: [number, number];
}

export interface RiderProfile {
  vehicleType?: VehicleType;
  rejectionReason?: string;
  isOnline: boolean;
  location?: GeoPoint;
  locationAt?: Date;
  /** Job in progress. Non-null means the rider is busy. */
  activeOrder: Types.ObjectId | null;
  /** Job currently on the rider's screen. Ignored once expired. */
  offer: { order: Types.ObjectId; expiresAt: Date } | null;
  ratingSum: number;
  ratingCount: number;
  deliveryCount: number;
}

export interface IUser {
  _id: Types.ObjectId;
  role: Role;
  status: UserStatus;
  name: string;
  email: string;
  emailVerified: boolean;
  phone?: string;
  passwordHash?: string;
  googleId?: string;
  photoUrl?: string;
  rider?: RiderProfile;
  createdAt: Date;
  updatedAt: Date;
}
export type UserDoc = HydratedDocument<IUser>;

export const geoPointSchema = new Schema<GeoPoint>(
  {
    type: { type: String, enum: ['Point'], required: true },
    coordinates: { type: [Number], required: true },
  },
  { _id: false },
);

const riderSchema = new Schema<RiderProfile>(
  {
    vehicleType: { type: String, enum: VEHICLE_TYPES },
    rejectionReason: String,
    isOnline: { type: Boolean, default: false },
    location: { type: geoPointSchema, default: undefined },
    locationAt: Date,
    activeOrder: { type: Schema.Types.ObjectId, ref: 'Order', default: null },
    offer: {
      type: new Schema(
        { order: { type: Schema.Types.ObjectId, ref: 'Order', required: true }, expiresAt: { type: Date, required: true } },
        { _id: false },
      ),
      default: null,
    },
    ratingSum: { type: Number, default: 0 },
    ratingCount: { type: Number, default: 0 },
    deliveryCount: { type: Number, default: 0 },
  },
  { _id: false },
);

const userSchema = new Schema<IUser>(
  {
    role: { type: String, enum: ROLES, required: true },
    status: { type: String, enum: USER_STATUSES, required: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true, unique: true },
    emailVerified: { type: Boolean, default: false },
    phone: String,
    passwordHash: { type: String, select: false },
    googleId: { type: String, unique: true, sparse: true },
    photoUrl: String,
    rider: { type: riderSchema, default: undefined },
  },
  { timestamps: true },
);

userSchema.index({ role: 1, status: 1, createdAt: -1 });
userSchema.index({ 'rider.location': '2dsphere' });

export const User = model<IUser>('User', userSchema);
