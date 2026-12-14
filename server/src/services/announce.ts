import type { IOrder, IUser } from '../models';
import type { TripEvent } from '../constants';
import { emitOrderChanged, emitToAdmins, emitToUser } from '../realtime/events';
import { sendPush } from './push';
import { jobCardView } from './views';

// Open pages hear about things through the socket. The same news goes out as a notification for
// phones that are locked and pages that are closed.

const customerNews: Partial<Record<TripEvent, [title: string, body: string]>> = {
  accepted: ['We found a rider', 'A rider is coming for your parcel.'],
  arrived_at_pickup: ['Your rider is at the pickup', 'Please hand over the parcel.'],
  picked_up: ['Parcel picked up', 'Your parcel is on its way.'],
  arrived_at_dropoff: ['Your rider is at the drop-off', 'Your parcel is being handed over.'],
  delivered: ['Parcel delivered', 'Tap to rate your rider.'],
  no_rider_found: ['No rider is free right now', 'Tap to try again.'],
};

/** An order moved on. */
export function announceOrder(order: IOrder) {
  emitOrderChanged(order);
  const event = order.timeline.at(-1)?.event;
  const id = String(order._id);
  const customerPage = { url: `/trips/${id}`, tag: `trip-${id}` };

  if (event === 'cancelled') {
    if (order.cancellation?.by === 'admin') {
      void sendPush(order.customer, { title: 'Delivery cancelled', body: `Tumana cancelled it: ${order.cancellation.reason}`, ...customerPage });
    }
    if (order.rider) {
      void sendPush(order.rider, { title: 'Job cancelled', body: `${order.code} was cancelled.`, url: `/rider/jobs/${id}`, tag: `job-${id}` });
    }
    return;
  }
  const news = event && customerNews[event];
  if (news) void sendPush(order.customer, { title: news[0], body: news[1], ...customerPage });
  if (event === 'no_rider_found') {
    void sendPush('admins', { title: 'No rider found', body: `Nobody took order ${order.code}.`, url: `/admin/trips/${id}`, tag: `order-${id}` });
  }
}

export function announceNewOrder(order: IOrder) {
  const id = String(order._id);
  emitToAdmins('order:new', { orderId: id, code: order.code, status: order.status });
  const unpaid = order.status === 'awaiting_payment';
  void sendPush('admins', {
    title: unpaid ? 'Order waiting for payment' : 'New delivery request',
    body: `${order.code}: KES ${order.price.total.toLocaleString('en-KE')}`,
    url: unpaid ? '/admin/payments' : `/admin/trips/${id}`,
    tag: `order-${id}`,
  });
}

export function announcePaid(order: IOrder) {
  const id = String(order._id);
  emitToUser(order.customer, 'order:paid', { orderId: id });
  void sendPush(order.customer, { title: 'Payment received', body: 'We are looking for a rider.', url: `/trips/${id}`, tag: `trip-${id}` });
}

export function announceOffer(order: IOrder, riderId: IUser['_id'], expiresAt: Date) {
  emitToUser(riderId, 'job:offer', jobCardView(order, expiresAt));
  const seconds = Math.round((expiresAt.getTime() - Date.now()) / 1000);
  void sendPush(
    riderId,
    {
      title: `New job: KES ${order.price.total.toLocaleString('en-KE')}`,
      body: `${order.pickup.address} to ${order.dropoff.address}. Answer within ${seconds} seconds.`,
      url: '/rider',
      tag: 'offer',
    },
    { ttlSeconds: seconds },
  );
}

const canBeApproved = (u: IUser) =>
  u.role === 'rider' && u.status === 'pending_approval' && !!u.phone && !!u.rider?.vehicleType && !u.rider.rejectionReason;

/** A waiting rider signed up or changed something. `before` keeps small edits from notifying admins again. */
export function announceWaitingRider(rider: IUser, before?: IUser) {
  emitToAdmins('rider:pending', { riderId: String(rider._id) });
  if (!canBeApproved(rider) || (before && canBeApproved(before))) return;
  void sendPush('admins', { title: 'New rider to approve', body: `${rider.name} is waiting.`, url: '/admin/riders', tag: `rider-${String(rider._id)}` });
}

export function announceDecision(rider: IUser, reason?: string) {
  void sendPush(rider._id, {
    ...(reason ? { title: 'Please fix something', body: reason } : { title: 'You are approved', body: 'Go online to get jobs.' }),
    url: '/rider',
    tag: 'account',
  });
}
