import { Schema, model, type Types } from 'mongoose';

/** One browser that may be woken with a notification. Only used while its session exists. */
export interface IPushSubscription {
  _id: Types.ObjectId;
  user: Types.ObjectId;
  session: Types.ObjectId;
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

const subscriptionSchema = new Schema<IPushSubscription>(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    session: { type: Schema.Types.ObjectId, ref: 'Session', required: true },
    endpoint: { type: String, required: true, unique: true },
    keys: {
      type: new Schema({ p256dh: { type: String, required: true }, auth: { type: String, required: true } }, { _id: false }),
      required: true,
    },
  },
  { timestamps: true },
);
export const PushSubscription = model<IPushSubscription>('PushSubscription', subscriptionSchema);

/** The key pair browsers know this server by. Single document, always `_id: 'app'`. */
export interface IPushKeys {
  _id: string;
  publicKey: string;
  privateKey: string;
}
export const PushKeys = model<IPushKeys>(
  'PushKeys',
  new Schema<IPushKeys>({
    _id: { type: String, default: 'app' },
    publicKey: { type: String, required: true },
    privateKey: { type: String, required: true },
  }),
);
