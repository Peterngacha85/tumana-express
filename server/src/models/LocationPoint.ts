import { Schema, model, type Types } from 'mongoose';
import { LOCATION_HISTORY_DAYS } from '../constants';

/** Location history. MongoDB deletes each point 30 days after it was recorded. */
export interface ILocationPoint {
  _id: Types.ObjectId;
  rider: Types.ObjectId;
  order: Types.ObjectId | null;
  lat: number;
  lng: number;
  heading?: number;
  speed?: number;
  recordedAt: Date;
}

const locationPointSchema = new Schema<ILocationPoint>(
  {
    rider: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    order: { type: Schema.Types.ObjectId, ref: 'Order', default: null },
    lat: { type: Number, required: true },
    lng: { type: Number, required: true },
    heading: Number,
    speed: Number,
    recordedAt: { type: Date, required: true },
  },
  { versionKey: false },
);
locationPointSchema.index({ order: 1, recordedAt: 1 });
locationPointSchema.index({ recordedAt: 1 }, { expireAfterSeconds: LOCATION_HISTORY_DAYS * 86_400 });

export const LocationPoint = model<ILocationPoint>('LocationPoint', locationPointSchema);
