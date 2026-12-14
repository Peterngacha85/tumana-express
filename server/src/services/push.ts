import type { Types } from 'mongoose';
import webpush from 'web-push';
import { env } from '../config/env';
import { logger } from '../lib/logger';
import { PushKeys, PushSubscription, Session, User, type IPushKeys, type IPushSubscription } from '../models';

export interface PushMessage {
  title: string;
  body: string;
  /** The page it opens. */
  url: string;
  /** A newer message with the same tag replaces the older one. */
  tag: string;
}

/** Browsers hand us the address to send to, so only their own services are accepted. */
const PUSH_HOSTS = /^(fcm\.googleapis\.com|([\w-]+\.)+push\.services\.mozilla\.com|([\w-]+\.)+notify\.windows\.com|([\w-]+\.)*push\.apple\.com)$/;
export function isPushEndpoint(endpoint: string): boolean {
  if (!URL.canParse(endpoint)) return false;
  const { protocol, hostname, port } = new URL(endpoint);
  return protocol === 'https:' && port === '' && PUSH_HOSTS.test(hostname);
}

const MOST_PER_USER = 10;
const HOUR = 3600;

/** Made on first use and kept, because every subscription is tied to them. */
export async function pushKeys(): Promise<IPushKeys> {
  const existing = await PushKeys.findById('app').lean();
  if (existing) return existing;
  return PushKeys.findByIdAndUpdate(
    'app',
    { $setOnInsert: webpush.generateVAPIDKeys() },
    { upsert: true, returnDocument: 'after' },
  )
    .orFail()
    .lean();
}

/** A browser belongs to whoever is signed in on it now. */
export async function savePush(user: Types.ObjectId, session: string, { endpoint, keys }: Pick<IPushSubscription, 'endpoint' | 'keys'>) {
  await PushSubscription.findOneAndUpdate({ endpoint }, { $set: { user, session, keys } }, { upsert: true });
  const old = await PushSubscription.find({ user }).sort({ updatedAt: -1 }).skip(MOST_PER_USER).select('_id').lean();
  if (old.length > 0) await PushSubscription.deleteMany({ _id: { $in: old.map((s) => s._id) } });
}

export const removePush = (user: Types.ObjectId, endpoint: string) => PushSubscription.deleteOne({ user, endpoint });

/** Signing out or being signed out anywhere ends the session, and with it the notifications. */
async function activeSubscriptions(filter: object): Promise<IPushSubscription[]> {
  const all = await PushSubscription.find(filter).lean<IPushSubscription[]>();
  if (all.length === 0) return all;
  const sessions = await Session.find({ _id: { $in: all.map((s) => s.session) }, expiresAt: { $gt: new Date() } }).select('_id').lean();
  const alive = new Set(sessions.map((s) => String(s._id)));
  return all.filter((s) => alive.has(String(s.session)));
}

export const usersWithPush = async () => (await activeSubscriptions({})).map((s) => s.user);

interface Options {
  /** How long the message still makes sense for a phone that is switched off. */
  ttlSeconds?: number;
}

/** Never throws and is never waited for: an order must not fail because a phone cannot be reached. */
export async function sendPush(to: Types.ObjectId | 'admins', message: PushMessage, { ttlSeconds = HOUR }: Options = {}) {
  try {
    const users = to === 'admins' ? await User.find({ role: 'admin', status: 'active' }).distinct('_id') : [to];
    const subscriptions = await activeSubscriptions({ user: { $in: users } });
    if (subscriptions.length === 0) return;
    const { publicKey, privateKey } = await pushKeys();
    const contact = env.FRONTEND_URL.startsWith('https://') ? env.FRONTEND_URL : 'https://tumanaexpress.com';
    const options = {
      TTL: ttlSeconds,
      urgency: 'high' as const, // wakes a sleeping phone
      timeout: 10_000,
      vapidDetails: { subject: contact, publicKey, privateKey },
    };
    await Promise.all(
      subscriptions.map(async ({ _id, endpoint, keys }) => {
        try {
          await webpush.sendNotification({ endpoint, keys }, JSON.stringify(message), options);
        } catch (err) {
          const status = (err as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410) await PushSubscription.deleteOne({ _id }); // switched off in the browser
          else logger.warn({ status, host: new URL(endpoint).hostname }, 'push message not sent');
        }
      }),
    );
  } catch (err) {
    logger.error({ err }, 'push failed');
  }
}
