import { Schema, model, type Types } from 'mongoose';

export interface IRating {
  _id: Types.ObjectId;
  order: Types.ObjectId;
  rider: Types.ObjectId;
  customer: Types.ObjectId;
  stars: number;
  comment?: string;
  createdAt: Date;
}

const ratingSchema = new Schema<IRating>(
  {
    order: { type: Schema.Types.ObjectId, ref: 'Order', required: true, unique: true },
    rider: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    customer: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    stars: { type: Number, required: true, min: 1, max: 5 },
    comment: String,
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

export const Rating = model<IRating>('Rating', ratingSchema);
