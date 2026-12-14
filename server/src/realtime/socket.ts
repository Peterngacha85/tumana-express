import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import { z } from 'zod';
import { ACTIVE_TRIP } from '../constants';
import { env } from '../config/env';
import { forbidden, HttpError, notFound } from '../lib/errors';
import { logger } from '../lib/logger';
import { objectId, parse } from '../lib/validation';
import { authenticate } from '../middleware/auth';
import { Order } from '../models';
import { recordLocation } from '../services/tracking';
import { rooms, setIo } from './events';

const locationSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  // Browsers report null when the phone does not know.
  heading: z.number().min(0).max(360).nullish().transform((v) => v ?? undefined),
  speed: z.number().min(0).max(100).nullish().transform((v) => v ?? undefined),
});

/** Riders send every 3 s at most; anything faster than this is ignored. */
const MIN_LOCATION_GAP_MS = 1000;

type Ack = (reply: { ok: boolean; error?: { code: string; message: string } }) => void;

/** Runs a socket handler and reports the outcome to the sender, if they asked for it. */
async function reply(ack: unknown, work: () => Promise<void>) {
  const send = typeof ack === 'function' ? (ack as Ack) : () => {};
  try {
    await work();
    send({ ok: true });
  } catch (err) {
    if (!(err instanceof HttpError)) logger.error({ err }, 'socket handler failed');
    const known = err instanceof HttpError ? err : new HttpError(500, 'INTERNAL', 'Something went wrong');
    send({ ok: false, error: { code: known.code, message: known.message } });
  }
}

export function createSocketServer(http: HttpServer): Server {
  const io = new Server(http, { cors: { origin: env.WEBSOCKET_ORIGIN, credentials: true }, maxHttpBufferSize: 10_000 });

  io.use(async (socket, next) => {
    try {
      const token: unknown = socket.handshake.auth.token;
      const { user, sessionId } = await authenticate(typeof token === 'string' ? token : undefined);
      socket.data = { userId: user._id, role: user.role };
      await socket.join([rooms.user(user._id), rooms.session(sessionId)]);
      if (user.role === 'admin') await socket.join(rooms.admin);
      next();
    } catch (err) {
      next(new Error(err instanceof HttpError ? err.code : 'INTERNAL'));
    }
  });

  io.on('connection', (socket) => {
    const { userId, role } = socket.data;

    /** The customer follows their own running order. */
    socket.on('trip:join', (payload: unknown, ack: unknown) =>
      reply(ack, async () => {
        if (role !== 'customer') throw forbidden();
        const { orderId } = parse(z.object({ orderId: objectId }), payload);
        const order = await Order.exists({
          _id: orderId,
          customer: userId,
          status: { $in: ['awaiting_payment', 'searching', ...ACTIVE_TRIP] },
        });
        if (!order) throw notFound('Trip');
        await socket.join(rooms.trip(orderId));
      }),
    );

    let lastFix = 0;
    socket.on('location:update', (payload: unknown, ack: unknown) =>
      reply(ack, async () => {
        if (role !== 'rider') throw forbidden();
        const fix = parse(locationSchema, payload);
        if (Date.now() - lastFix < MIN_LOCATION_GAP_MS) return;
        lastFix = Date.now();
        await recordLocation(userId, fix);
      }),
    );
  });

  setIo(io);
  return io;
}
