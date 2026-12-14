import type { Server } from 'socket.io';
import type { Types } from 'mongoose';
import type { IOrder } from '../models';

type Id = Types.ObjectId | string;

let io: Server | null = null;
export const setIo = (server: Server | null) => {
  io = server;
};

export const rooms = {
  user: (id: Id) => `user:${id}`,
  session: (id: Id) => `session:${id}`,
  trip: (orderId: Id) => `trip:${orderId}`,
  admin: 'admin',
};

/**
 * Tells everyone involved that an order changed. Carries status only: each role then loads its own
 * view of the order, so nothing private can leak through a shared broadcast.
 */
export function emitOrderChanged(
  order: Pick<IOrder, '_id' | 'customer' | 'rider' | 'status' | 'payment_status' | 'timeline' | 'cancellation'>,
) {
  if (!io) return;
  let target = io.to(rooms.trip(order._id)).to(rooms.user(order.customer)).to(rooms.admin);
  if (order.rider) target = target.to(rooms.user(order.rider));
  target.emit('trip:update', {
    orderId: String(order._id),
    status: order.status,
    payment_status: order.payment_status,
    /** What just happened. Finer than the status: it also says when the rider arrives somewhere. */
    event: order.timeline.at(-1)?.event,
    cancelledBy: order.cancellation?.by,
  });
}

/** Ends live tracking: nobody keeps receiving the rider's position after the trip. */
export const closeTripRoom = (orderId: Id) => io?.in(rooms.trip(orderId)).socketsLeave(rooms.trip(orderId));

export const emitToUser = (userId: Id, event: string, payload: unknown) =>
  io?.to(rooms.user(userId)).emit(event, payload);
export const emitToTrip = (orderId: Id, event: string, payload: unknown) =>
  io?.to(rooms.trip(orderId)).emit(event, payload);
export const emitToAdmins = (event: string, payload: unknown) => io?.to(rooms.admin).emit(event, payload);

export const disconnectUser = (userId: Id) => io?.in(rooms.user(userId)).disconnectSockets(true);
export const disconnectSession = (sessionId: Id) => io?.in(rooms.session(sessionId)).disconnectSockets(true);
