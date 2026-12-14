import { DateTime } from 'luxon';
import mongoose, { type Types } from 'mongoose';
import { Router } from 'express';
import { z } from 'zod';
import { ACTIVE_TRIP, ORDER_STATUSES, USER_STATUSES, VEHICLE_TYPES, type Role } from '../constants';
import { env } from '../config/env';
import { conflict, HttpError, isDuplicateKey, notFound } from '../lib/errors';
import { escapeRegex, name, objectId, pagination, parse, password, phone } from '../lib/validation';
import { requireRole } from '../middleware/auth';
import { AuditLog, LocationPoint, Order, Rating, Settings, User, type IOrder, type IUser } from '../models';
import { emitToUser } from '../realtime/events';
import { announceDecision } from '../services/announce';
import { hashPassword, revokeSessions } from '../services/auth';
import { declineOffer } from '../services/dispatch';
import { cancelOrder, markPaid } from '../services/orders';
import { isMainAdmin } from '../services/seed';
import { getSettings } from '../services/settings';
import { adminOrderView, userView } from '../services/views';

const idSchema = z.object({ id: objectId });
const reasonSchema = z.object({ reason: z.string().trim().min(2, 'Give a reason').max(300) });
const day = z.iso.date();
const dateRange = { from: day.optional(), to: day.optional() };
const money = z.number().min(0).max(1_000_000);
const rateSchema = z.object({ baseFee: money, perKm: money });

const settingsSchema = z.strictObject({
  pricing: z.strictObject({ foot: rateSchema, motorcycle: rateSchema, car: rateSchema }).partial().optional(),
  minFare: money.optional(),
  codMaxKm: z.number().min(0).max(2000).optional(),
  adminPhone: z.union([z.literal(''), phone]).optional(),
});

const zoned = (date: string) => DateTime.fromISO(date, { zone: env.TIMEZONE });
/** Whole days in Kenyan time, both ends included. */
const between = (from?: string, to?: string) => ({
  ...(from && { $gte: zoned(from).startOf('day').toJSDate() }),
  ...(to && { $lte: zoned(to).endOf('day').toJSDate() }),
});

const audit = (admin: IUser, action: string, targetId?: string, details?: unknown) =>
  AuditLog.create({ admin: admin._id, action, targetId, details });

/** Attaches customer and rider to a page of orders with one query. */
async function withPeople(orders: IOrder[]) {
  const ids = orders.flatMap((o) => (o.rider ? [o.customer, o.rider] : [o.customer]));
  const people = new Map((await User.find({ _id: { $in: ids } }).lean()).map((u) => [String(u._id), u]));
  return orders.map((o) =>
    adminOrderView(o, people.get(String(o.customer)) ?? null, (o.rider && people.get(String(o.rider))) ?? null),
  );
}

async function findOrder(id: string): Promise<IOrder> {
  const order = await Order.findById(id).lean();
  if (!order) throw notFound('Order');
  return order;
}

const personMatches = (search: string) => {
  const pattern = { $regex: escapeRegex(search), $options: 'i' };
  // Numbers are stored as +254…, but people search for 07….
  const phonePattern = { $regex: escapeRegex(search.replace(/[\s()-]/g, '').replace(/^0(?=\d)/, '+254')) };
  return [{ name: pattern }, { email: pattern }, { phone: phonePattern }];
};

async function matching(search: string) {
  const people = await User.find({ $or: personMatches(search) }).select('_id').limit(500).lean();
  const ids = people.map((p) => p._id);
  return {
    $or: [{ code: { $regex: escapeRegex(search), $options: 'i' } }, { customer: { $in: ids } }, { rider: { $in: ids } }],
  };
}

async function listUsers(role: Role, query: unknown, extra: object = {}) {
  const { page, limit, status, search } = parse(
    z.object({ ...pagination, status: z.enum(USER_STATUSES).optional(), search: z.string().trim().max(80).optional() }),
    query,
  );
  const filter = {
    role,
    ...(status && { status }),
    ...(search && { $or: personMatches(search) }),
    ...extra,
  };
  const [users, total] = await Promise.all([
    User.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);
  return { users: users.map(userView), page, total };
}

export function adminRoutes(): Router {
  const router = Router();
  router.use(requireRole(['admin']));

  // --- Live map -------------------------------------------------------------

  router.get('/live', async (_req, res) => {
    const [riders, trips] = await Promise.all([
      User.find({ role: 'rider', 'rider.isOnline': true }).lean(),
      Order.find({ status: { $in: ACTIVE_TRIP } }).lean(),
    ]);
    res.json({
      riders: riders.map((r) => ({
        ...userView(r),
        location: r.rider?.location
          ? { lng: r.rider.location.coordinates[0], lat: r.rider.location.coordinates[1], at: r.rider.locationAt }
          : null,
      })),
      trips: await withPeople(trips),
    });
  });

  // --- Trips ----------------------------------------------------------------

  router.get('/orders', async (req, res) => {
    const q = parse(
      z.object({
        ...pagination,
        ...dateRange,
        status: z.enum(ORDER_STATUSES).optional(),
        rider: objectId.optional(),
        customer: objectId.optional(),
        /** Part of the order code, or of a customer's or rider's name, email or phone number. */
        search: z.string().trim().max(80).optional(),
      }),
      req.query,
    );
    const filter = {
      ...(q.search && (await matching(q.search))),
      ...(q.status && { status: q.status }),
      ...(q.rider && { rider: q.rider }),
      ...(q.customer && { customer: q.customer }),
      ...((q.from || q.to) && { createdAt: between(q.from, q.to) }),
    };
    const [orders, total] = await Promise.all([
      Order.find(filter)
        .sort({ createdAt: -1 })
        .skip((q.page - 1) * q.limit)
        .limit(q.limit)
        .select('-route -approachRoute')
        .lean<IOrder[]>(),
      Order.countDocuments(filter),
    ]);
    res.json({ orders: await withPeople(orders), page: q.page, total });
  });

  router.get('/orders/:id', async (req, res) => {
    const order = await findOrder(parse(idSchema, req.params).id);
    const [view, rating] = await Promise.all([withPeople([order]), Rating.findOne({ order: order._id }).lean()]);
    res.json({
      order: { ...view[0], route: order.route },
      rating: rating && { stars: rating.stars, comment: rating.comment ?? null, createdAt: rating.createdAt },
    });
  });

  /** Where the rider actually went. Points are deleted after 30 days, so old trips return none. */
  router.get('/orders/:id/route-history', async (req, res) => {
    const order = await findOrder(parse(idSchema, req.params).id);
    const points = await LocationPoint.find({ order: order._id }).sort({ recordedAt: 1 }).lean();
    res.json({
      points: points.map(({ lat, lng, heading, speed, recordedAt }) => ({ lat, lng, heading, speed, at: recordedAt })),
    });
  });

  router.post('/orders/:id/cancel', async (req, res) => {
    const { id } = parse(idSchema, req.params);
    const { reason } = parse(reasonSchema, req.body);
    await cancelOrder(id, req.user, reason);
    await audit(req.user, 'order.cancel', id, { reason });
    res.status(204).end();
  });

  // --- Payments -------------------------------------------------------------

  const paymentViews = {
    awaiting_payment: { status: 'awaiting_payment' },
    cash_handed_over: { payment_status: 'cod_collected', 'cash.handedOverAt': { $ne: null } },
    /** Paid up front but never delivered, so the money has to go back. */
    refund_due: { payment_status: 'paid', status: 'cancelled', refundedAt: null },
  } as const;

  router.get('/payments', async (req, res) => {
    const q = parse(
      z.object({
        ...pagination,
        view: z.enum(['awaiting_payment', 'cash_handed_over', 'refund_due']),
      }),
      req.query,
    );
    const filter = paymentViews[q.view];
    const [orders, total] = await Promise.all([
      Order.find(filter)
        .sort({ createdAt: -1 })
        .skip((q.page - 1) * q.limit)
        .limit(q.limit)
        .select('-route -approachRoute')
        .lean<IOrder[]>(),
      Order.countDocuments(filter),
    ]);
    res.json({ orders: await withPeople(orders), page: q.page, total });
  });

  router.post('/orders/:id/mark-paid', async (req, res) => {
    const { id } = parse(idSchema, req.params);
    const order = await markPaid(id, req.user._id);
    await audit(req.user, 'order.mark_paid', id, { total: order.price.total });
    res.json({ order: (await withPeople([order]))[0] });
  });

  router.post('/orders/:id/mark-refunded', async (req, res) => {
    const { id } = parse(idSchema, req.params);
    const order = await Order.findOneAndUpdate(
      { _id: id, ...paymentViews.refund_due },
      { $set: { refundedAt: new Date() } },
      { returnDocument: 'after' },
    ).lean();
    if (!order) throw conflict('INVALID_STATUS', 'There is nothing to refund on this order');
    await audit(req.user, 'order.mark_refunded', id, { total: order.price.total });
    res.status(204).end();
  });

  const cashWithRider = { payment_status: 'cod_collected' as const, 'cash.handedOverAt': null };

  /** Cash the riders still carry, one entry per rider. */
  router.get('/cash', async (_req, res) => {
    const orders = await Order.find(cashWithRider)
      .sort({ deliveredAt: 1 })
      .select('code rider cash price.total deliveredAt')
      .lean();
    const riders = await User.find({ _id: { $in: orders.map((o) => o.rider) } }).lean();
    res.json({
      riders: riders
        .map((rider) => {
          const own = orders.filter((o) => String(o.rider) === String(rider._id));
          return {
            id: String(rider._id),
            name: rider.name,
            phone: rider.phone ?? null,
            total: own.reduce((sum, o) => sum + o.cash!.amount, 0),
            deliveries: own.map((o) => ({
              id: String(o._id),
              code: o.code,
              amount: o.cash!.amount,
              price: o.price.total,
              deliveredAt: o.deliveredAt,
            })),
          };
        })
        .sort((a, b) => b.total - a.total),
    });
  });

  /** Takes the exact deliveries the admin was looking at, so cash collected a moment later is not ticked off too. */
  router.post('/cash/handed-over', async (req, res) => {
    const { orderIds } = parse(z.object({ orderIds: z.array(objectId).min(1).max(1000) }), req.body);
    const handedOverAt = new Date();
    const mark = { 'cash.handedOverAt': handedOverAt, 'cash.handedOverMarkedBy': req.user._id };
    await Order.updateMany({ _id: { $in: orderIds }, ...cashWithRider }, { $set: mark });
    const done = await Order.find({ _id: { $in: orderIds }, ...mark }).select('cash').lean();
    if (done.length === 0) throw conflict('INVALID_STATUS', 'This cash was already marked as received');
    const amount = done.reduce((sum, o) => sum + o.cash!.amount, 0);
    await audit(req.user, 'cash.handed_over', undefined, { amount, orderIds: done.map((o) => String(o._id)) });
    res.json({ amount });
  });

  // --- Riders ---------------------------------------------------------------

  router.get('/riders', async (req, res) => {
    res.json(await listUsers('rider', req.query));
  });

  /** Riders waiting for a decision. Rejected ones come back here once they update their details. */
  router.get('/riders/pending', async (req, res) => {
    res.json(
      await listUsers('rider', { ...req.query, status: 'pending_approval' }, { 'rider.rejectionReason': null }),
    );
  });

  async function updateRider(id: string, filter: object, update: object, problem: string): Promise<IUser> {
    const rider = await User.findOneAndUpdate({ _id: id, role: 'rider', ...filter }, update, {
      returnDocument: 'after',
    }).lean();
    if (rider) {
      emitToUser(rider._id, 'account:update', { status: rider.status });
      return rider;
    }
    if (!(await User.exists({ _id: id, role: 'rider' }))) throw notFound('Rider');
    throw conflict('INVALID_STATUS', problem);
  }

  router.post('/riders/:id/approve', async (req, res) => {
    const { id } = parse(idSchema, req.params);
    const rider = await updateRider(
      id,
      { status: 'pending_approval', phone: { $ne: null }, 'rider.vehicleType': { $ne: null } },
      { $set: { status: 'active' }, $unset: { 'rider.rejectionReason': 1 } },
      'This rider is not waiting for approval, or has not added a phone number and vehicle type yet',
    );
    announceDecision(rider);
    await audit(req.user, 'rider.approve', id);
    res.json({ user: userView(rider) });
  });

  router.post('/riders/:id/reject', async (req, res) => {
    const { id } = parse(idSchema, req.params);
    const { reason } = parse(reasonSchema, req.body);
    const rider = await updateRider(
      id,
      { status: 'pending_approval' },
      { $set: { 'rider.rejectionReason': reason } },
      'This rider is not waiting for approval',
    );
    announceDecision(rider, reason);
    await audit(req.user, 'rider.reject', id, { reason });
    res.json({ user: userView(rider) });
  });

  router.post('/riders/:id/suspend', async (req, res) => {
    const { id } = parse(idSchema, req.params);
    const rider = await updateRider(
      id,
      { status: 'active', 'rider.activeOrder': null },
      { $set: { status: 'suspended', 'rider.isOnline': false } },
      'This rider is not active, or is on a trip. Cancel or finish the trip first.',
    );
    if (rider.rider?.offer) await declineOffer(rider.rider.offer.order, rider._id);
    await audit(req.user, 'rider.suspend', id);
    res.json({ user: userView(rider) });
  });

  router.post('/riders/:id/reactivate', async (req, res) => {
    const { id } = parse(idSchema, req.params);
    const rider = await updateRider(
      id,
      { status: 'suspended' },
      { $set: { status: 'active' } },
      'This rider is not suspended',
    );
    await audit(req.user, 'rider.reactivate', id);
    res.json({ user: userView(rider) });
  });

  router.patch('/riders/:id', async (req, res) => {
    const { id } = parse(idSchema, req.params);
    const { vehicleType } = parse(z.object({ vehicleType: z.enum(VEHICLE_TYPES) }), req.body);
    const rider = await updateRider(
      id,
      { 'rider.activeOrder': null },
      { $set: { 'rider.vehicleType': vehicleType } },
      'This rider is on a trip. Change the vehicle afterwards.',
    );
    await audit(req.user, 'rider.vehicle_type', id, { vehicleType });
    res.json({ user: userView(rider) });
  });

  // --- Customers ------------------------------------------------------------

  router.get('/customers', async (req, res) => {
    const { users, ...rest } = await listUsers('customer', req.query);
    const counts = await Order.aggregate<{ _id: Types.ObjectId; count: number }>([
      { $match: { customer: { $in: users.map((u) => new mongoose.Types.ObjectId(u.id)) } } },
      { $group: { _id: '$customer', count: { $sum: 1 } } },
    ]);
    const orders = new Map(counts.map((c) => [String(c._id), c.count]));
    res.json({ users: users.map((u) => ({ ...u, orderCount: orders.get(u.id) ?? 0 })), ...rest });
  });

  for (const [action, from, to] of [
    ['suspend', 'active', 'suspended'],
    ['reactivate', 'suspended', 'active'],
  ] as const) {
    router.post(`/customers/:id/${action}`, async (req, res) => {
      const { id } = parse(idSchema, req.params);
      const user = await User.findOneAndUpdate(
        { _id: id, role: 'customer', status: from },
        { $set: { status: to } },
        { returnDocument: 'after' },
      ).lean();
      if (!user) throw conflict('INVALID_STATUS', `There is no ${from} customer with this id`);
      if (to === 'suspended') await revokeSessions(user._id);
      await audit(req.user, `customer.${action}`, id);
      res.json({ user: userView(user) });
    });
  }

  // --- Settings -------------------------------------------------------------

  const settingsView = async () => {
    const { pricing, minFare, codMaxKm, longDistancePaymentMode, adminPhone } = await getSettings();
    return { pricing, minFare, codMaxKm, longDistancePaymentMode, adminPhone, mpesa: 'coming_soon' };
  };

  router.get('/settings', async (_req, res) => {
    res.json({ settings: await settingsView() });
  });

  router.patch('/settings', async (req, res) => {
    const { pricing = {}, ...rest } = parse(settingsSchema, req.body);
    await getSettings(); // make sure the document exists
    const rates = Object.fromEntries(Object.entries(pricing).map(([vehicle, rate]) => [`pricing.${vehicle}`, rate]));
    await Settings.updateOne({ _id: 'app' }, { $set: { ...rest, ...rates } });
    await audit(req.user, 'settings.update', undefined, req.body);
    res.json({ settings: await settingsView() });
  });

  // --- Reports, audit log, admins -------------------------------------------

  router.get('/reports', async (req, res) => {
    const q = parse(z.object(dateRange), req.query);
    const today = DateTime.now().setZone(env.TIMEZONE);
    const to = q.to ?? today.toISODate()!;
    const from = q.from ?? zoned(to).minus({ days: 29 }).toISODate()!;
    if (from > to) throw new HttpError(400, 'BAD_RANGE', 'The first day must be before the last day');
    if (zoned(to).diff(zoned(from), 'years').years > 5) throw new HttpError(400, 'BAD_RANGE', 'Choose at most 5 years');
    const match = { $match: { status: 'delivered', deliveredAt: between(from, to) } };
    const sums = { deliveries: { $sum: 1 }, revenue: { $sum: '$price.total' } };

    const [days, riders] = await Promise.all([
      Order.aggregate<{ _id: string; deliveries: number; revenue: number }>([
        match,
        {
          $group: {
            _id: { $dateToString: { date: '$deliveredAt', format: '%Y-%m-%d', timezone: env.TIMEZONE } },
            ...sums,
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Order.aggregate<{ _id: Types.ObjectId; deliveries: number; revenue: number }>([
        match,
        { $group: { _id: '$rider', ...sums } },
        { $sort: { deliveries: -1, revenue: -1 } },
        { $limit: 10 },
      ]),
    ]);
    const names = new Map(
      (await User.find({ _id: { $in: riders.map((r) => r._id) } }).select('name').lean()).map((u) => [String(u._id), u.name]),
    );
    res.json({
      from,
      to,
      days: days.map(({ _id, ...rest }) => ({ date: _id, ...rest })),
      topRiders: riders.map(({ _id, ...rest }) => ({ id: String(_id), name: names.get(String(_id)) ?? null, ...rest })),
    });
  });

  router.get('/audit-log', async (req, res) => {
    const { page, limit } = parse(z.object(pagination), req.query);
    const [entries, total] = await Promise.all([
      AuditLog.find()
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      AuditLog.countDocuments(),
    ]);
    res.json({ entries, page, total });
  });

  const adminView = (user: IUser, viewer: IUser) => ({
    ...userView(user),
    /** Set in .env or Render, so it cannot be switched off here. */
    isMain: isMainAdmin(user.email),
    isYou: String(user._id) === String(viewer._id),
  });

  router.get('/admins', async (req, res) => {
    const admins = await User.find({ role: 'admin' }).sort({ createdAt: 1 }).lean();
    res.json({ admins: admins.map((a) => adminView(a, req.user)) });
  });

  /** Every admin has full rights, including adding more admins. */
  router.post('/admins', async (req, res) => {
    const input = parse(
      z.object({
        name,
        email: z.string().trim().toLowerCase().pipe(z.email('Enter a valid email')),
        password: password(12),
      }),
      req.body,
    );
    try {
      const { password: plain, ...rest } = input;
      const user = await User.create({
        ...rest,
        role: 'admin',
        status: 'active',
        passwordHash: await hashPassword(plain),
      });
      await audit(req.user, 'admin.create', String(user._id));
      res.status(201).json({ admin: adminView(user.toObject(), req.user) });
    } catch (err) {
      if (isDuplicateKey(err)) throw conflict('EMAIL_TAKEN', 'An account with this email already exists');
      throw err;
    }
  });

  for (const [action, from, to] of [
    ['suspend', 'active', 'suspended'],
    ['reactivate', 'suspended', 'active'],
  ] as const) {
    router.post(`/admins/:id/${action}`, async (req, res) => {
      const { id } = parse(idSchema, req.params);
      const target = await User.findOne({ _id: id, role: 'admin' }).lean();
      if (!target) throw notFound('Admin');
      if (id === String(req.user._id)) throw conflict('OWN_ACCOUNT', 'You cannot do this to your own account');
      if (isMainAdmin(target.email)) throw conflict('MAIN_ADMIN', 'The main admin can only be changed in the server settings');
      const admin = await User.findOneAndUpdate(
        { _id: id, role: 'admin', status: from },
        { $set: { status: to } },
        { returnDocument: 'after' },
      ).lean();
      if (!admin) throw conflict('INVALID_STATUS', `This admin is not ${from}`);
      if (to === 'suspended') await revokeSessions(admin._id);
      await audit(req.user, `admin.${action}`, id);
      res.json({ admin: adminView(admin, req.user) });
    });
  }

  return router;
}
