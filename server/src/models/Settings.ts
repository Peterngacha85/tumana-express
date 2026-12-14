import { Schema, model } from 'mongoose';
import type { VehicleType } from '../constants';

export interface VehicleRate {
  baseFee: number;
  perKm: number;
}

/** Single document, always `_id: 'app'`. */
export interface ISettings {
  _id: string;
  pricing: Record<VehicleType, VehicleRate>;
  minFare: number;
  codMaxKm: number;
  longDistancePaymentMode: 'manual';
  /** Shown to customers who must prepay. */
  adminPhone: string;
}

const rate = {
  type: new Schema<VehicleRate>(
    { baseFee: { type: Number, required: true, min: 0 }, perKm: { type: Number, required: true, min: 0 } },
    { _id: false },
  ),
  required: true,
};

const settingsSchema = new Schema<ISettings>(
  {
    _id: { type: String, default: 'app' },
    pricing: {
      type: new Schema({ foot: rate, motorcycle: rate, car: rate }, { _id: false }),
      required: true,
    },
    minFare: { type: Number, required: true, min: 0 },
    codMaxKm: { type: Number, required: true, min: 0 },
    longDistancePaymentMode: { type: String, enum: ['manual'], default: 'manual' },
    adminPhone: { type: String, default: '' },
  },
  { timestamps: true },
);

export const Settings = model<ISettings>('Settings', settingsSchema);
