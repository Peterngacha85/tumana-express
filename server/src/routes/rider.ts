import { DateTime } from 'luxon';
import { Types } from 'mongoose';
import { Router } from 'express';
import { z } from 'zod';
import { ACTIVE_TRIP } from '../constants';
import { env } from '../config/env';
import { conflict, notFound } from '../lib/errors';
import { objectId, pagination, parse } from '../lib/validation';
import { requireActiveRider, requireRole } from '../middleware/auth';
import { Order, User, type IOrder } from '../models';
import { declineOffer } from '../services/dispatch';
import { acceptOffer, riderStep } from '../services/orders';
import { getSettings } from '../services/settings';
import { photoUpload, savePhoto } from '../services/uploads';
import { jobCardView, riderOrderView, userView } from '../services/views';

const idSchema = z.object({ id: objectId });
const deliveredSchema = z.object({ cashCollected: z.number().min(0).max(1_000_000).optional() });

const jobView = async (order: IOrder) => riderOrderView(order, await User.findById(order.customer).lean());

export function riderRoutes(): Router {
  const router = Router();
  router.use(requireRole(['rider']));

  /** Everything the rider home screen needs, also after a reload in the middle of a job or an offer. */
  router.get('/home', async (req, res) => {
    const riderId = req.user._id;
    const startOfDay = DateTime.now().setZone(env.TIMEZONE).startOf('day').toJSDate();
    const [today, offered, active, settings] = await Promise.all([
      Order.aggregate<{ earnings: number; deliveries: number }>([
        { $match: { rider: riderId, status: 'delivered', deliveredAt: { $gte: startOfDay } } },
        { $group: { _id: null, earnings: { $sum: '$price.total' }, deliveries: { $sum: 1 } } },
      ]),
      Order.findOne({ status: 'searching', 'offer.rider': riderId, 'offer.expiresAt': { $gt: new Date() } }).lean(),
      Order.findOne({ rider: riderId, status: { $in: ACTIVE_TRIP } }).lean(),
      getSettings(),
    ]);
    res.json({
      user: userView(req.user),
      today: { earnings: today[0]?.earnings ?? 0, deliveries: today[0]?.deliveries ?? 0 },
      offer: offered ? jobCardView(offered, offered.offer!.expiresAt) : null,
      activeJob: active ? await jobView(active) : null,
      supportPhone: settings.adminPhone || null,
    });
  });

  router.get('/earnings', async (req, res) => {
    const { page, limit } = parse(z.object(pagination), req.query);
    const match = { rider: req.user._id, status: 'delivered' as const };
    const [orders, totals] = await Promise.all([
      Order.find(match)
        .sort({ deliveredAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .select('code price.total deliveredAt pickup.address dropoff.address')
        .lean(),
      Order.aggregate<{ amount: number; count: number }>([
        { $match: match },
        { $group: { _id: null, amount: { $sum: '$price.total' }, count: { $sum: 1 } } },
      ]),
    ]);
    res.json({
      deliveries: orders.map((o) => ({
        id: String(o._id),
        code: o.code,
        amount: o.price.total,
        deliveredAt: o.deliveredAt,
        pickup: o.pickup.address,
        dropoff: o.dropoff.address,
      })),
      totalAmount: totals[0]?.amount ?? 0,
      total: totals[0]?.count ?? 0,
      page,
    });
  });

  router.post('/online', requireActiveRider, async (req, res) => {
    const { online } = parse(z.object({ online: z.boolean() }), req.body);
    const user = await User.findOneAndUpdate(
      // Going offline in the middle of a job would cut the customer's tracking.
      { _id: req.user._id, status: 'active', ...(!online && { 'rider.activeOrder': null }) },
      { $set: { 'rider.isOnline': online } },
      { returnDocument: 'after' },
    ).lean();
    if (!user) throw conflict('JOB_ACTIVE', 'Finish your current job before going offline');
    if (!online && user.rider?.offer) await declineOffer(user.rider.offer.order, user._id);
    res.json({ user: userView(user) });
  });

  router.post('/jobs/:id/accept', requireActiveRider, async (req, res) => {
    const { id } = parse(idSchema, req.params);
    res.json({ job: await jobView(await acceptOffer(id, req.user._id)) });
  });

  router.post('/jobs/:id/decline', requireActiveRider, async (req, res) => {
    const { id } = parse(idSchema, req.params);
    if (!(await declineOffer(new Types.ObjectId(id), req.user._id))) {
      throw conflict('OFFER_GONE', 'This job is no longer available');
    }
    res.status(204).end();
  });

  router.get('/jobs/:id', async (req, res) => {
    const { id } = parse(idSchema, req.params);
    const order = await Order.findOne({ _id: id, rider: req.user._id }).lean();
    if (!order) throw notFound('Job');
    res.json({ job: await jobView(order) });
  });

  const steps = {
    'arrived-at-pickup': 'arrived_at_pickup',
    'picked-up': 'picked_up',
    'arrived-at-dropoff': 'arrived_at_dropoff',
  } as const;
  for (const [path, step] of Object.entries(steps)) {
    router.post(`/jobs/:id/${path}`, requireActiveRider, async (req, res) => {
      const { id } = parse(idSchema, req.params);
      res.json({ job: await jobView(await riderStep(id, req.user._id, step)) });
    });
  }

  router.post('/jobs/:id/proof', requireActiveRider, photoUpload, async (req, res) => {
    const { id } = parse(idSchema, req.params);
    const atDropoff = { _id: id, rider: req.user._id, status: 'on_the_way' as const, arrivedAtDropoffAt: { $ne: null } };
    const tooEarly = () => conflict('INVALID_STEP', 'Arrive at the drop-off before taking the photo');
    if (!(await Order.exists(atDropoff))) throw tooEarly();
    const proofPhotoUrl = await savePhoto(req.file, 'proofs');
    const order = await Order.findOneAndUpdate(atDropoff, { $set: { proofPhotoUrl } }, { returnDocument: 'after' }).lean();
    if (!order) throw tooEarly();
    res.json({ job: await jobView(order) });
  });

  router.post('/jobs/:id/delivered', requireActiveRider, async (req, res) => {
    const { id } = parse(idSchema, req.params);
    const { cashCollected } = parse(deliveredSchema, req.body);
    res.json({ job: await jobView(await riderStep(id, req.user._id, 'delivered', cashCollected)) });
  });

  return router;
}
