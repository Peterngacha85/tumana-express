import { Schema, model, type Types } from 'mongoose';

/** One per login. The refresh token points here, so deleting the row signs that device out. */
export interface ISession {
  _id: Types.ObjectId;
  user: Types.ObjectId;
  expiresAt: Date;
}

const sessionSchema = new Schema<ISession>({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  expiresAt: { type: Date, required: true },
});
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const Session = model<ISession>('Session', sessionSchema);
