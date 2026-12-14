import { Router } from 'express';
import { z } from 'zod';
import { PACKAGE_SIZES, SUGGESTED_VEHICLE, VEHICLE_TYPES } from '../constants';
import { HttpError, notFound } from '../lib/errors';
import { name, objectId, pagination, parse, phone } from '../lib/validation';
import { requireRole } from '../middleware/auth';
import { Order, User, type IOrder } from '../models';
import { cancelOrder, createOrder, quote, rateOrder, retrySearch } from '../services/orders';
import { getSettings } from '../services/settings';
import { customerOrderView } from '../services/views';

// Box around Kenya: catches swapped or mistyped coordinates, not exact borders.
const place = z.object({
  address: z.string().trim().min(2, 'Choose a location').max(200),
  lat: z.number().min(-5, 'We only deliver in Kenya').max(5.6, 'We only deliver in Kenya'),
  lng: z.number().min(33.8, 'We only deliver in Kenya').max(42, 'We only deliver in Kenya'),
});
const estimateSchema = z.object({
  pickup: place,
  dropoff: place,
  packageSize: z.enum(PACKAGE_SIZES),
  vehicleType: z.enum(VEHICLE_TYPES).optional(),
});
const orderSchema = estimateSchema.extend({
  vehicleType: z.enum(VEHICLE_TYPES),
  notes: z.string().trim().max(200).optional(),
  receiver: z.object({ name, phone }),
  /** The total the customer saw. Confirming fails if it no longer matches. */
  quotedTotal: z.number(),
});
const cancelSchema = z.object({ reason: z.string().trim().min(1).max(200).default('Cancelled by customer') });
const ratingSchema = z.object({
  stars: z.number().int().min(1).max(5),
  comment: z.string().trim().max(300).optional(),
});
const idSchema = z.object({ id: objectId });

const riderOf = (order: IOrder) => (order.rider ? User.findById(order.rider).lean() : null);

export function orderRoutes(): Router {
  const router = Router();
  router.use(requireRole(['customer']));

  router.post('/estimate', async (req, res) => {
    const input = parse(estimateSchema, req.body);
    const vehicleType = input.vehicleType ?? SUGGESTED_VEHICLE[input.packageSize];
    const { route, price, paymentMethod, settings } = await quote(input.pickup, input.dropoff, vehicleType);
    const prepay = paymentMethod === 'prepaid_manual';
    res.json({
      vehicleType,
      distanceKm: route.distanceKm,
      durationMin: route.durationMin,
      route: route.path,
      price,
      payment_method: paymentMethod,
      prepayment: prepay
        ? {
            message: 'For long distance, please pay before dispatch. Call us to arrange payment.',
            phone: settings.adminPhone || null,
          }
        : null,
      mpesa: { available: false, label: 'Coming soon' },
    });
  });

  router.post('/', async (req, res) => {
    const input = parse(orderSchema, req.body);
    if (!req.user.phone) {
      // Google accounts start without one, and the rider needs a number to call.
      throw new HttpError(400, 'PHONE_REQUIRED', 'Add your phone number before ordering');
    }
    const order = await createOrder(req.user._id, input);
    res.status(201).json({ order: customerOrderView(order, null) });
  });

  router.get('/', async (req, res) => {
    const { page, limit } = parse(z.object(pagination), req.query);
    const filter = { customer: req.user._id };
    const [orders, total] = await Promise.all([
      Order.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .select('code status pickup.address dropoff.address price.total createdAt ratingStars')
        .lean(),
      Order.countDocuments(filter),
    ]);
    res.json({
      orders: orders.map((o) => ({
        id: String(o._id),
        code: o.code,
        status: o.status,
        pickup: o.pickup.address,
        dropoff: o.dropoff.address,
        total: o.price.total,
        createdAt: o.createdAt,
        ratingStars: o.ratingStars ?? null,
      })),
      page,
      total,
    });
  });

  router.get('/:id', async (req, res) => {
    const { id } = parse(idSchema, req.params);
    const order = await Order.findOne({ _id: id, customer: req.user._id }).lean();
    if (!order) throw notFound('Order');
    const [rider, settings] = await Promise.all([riderOf(order), getSettings()]);
    res.json({ order: customerOrderView(order, rider), supportPhone: settings.adminPhone || null });
  });

  router.post('/:id/cancel', async (req, res) => {
    const { id } = parse(idSchema, req.params);
    await cancelOrder(id, req.user, parse(cancelSchema, req.body).reason);
    res.status(204).end();
  });

  router.post('/:id/retry', async (req, res) => {
    const { id } = parse(idSchema, req.params);
    const order = await retrySearch(id, req.user._id);
    res.json({ order: customerOrderView(order, null) });
  });

  router.post('/:id/rating', async (req, res) => {
    const { id } = parse(idSchema, req.params);
    const { stars, comment } = parse(ratingSchema, req.body);
    await rateOrder(id, req.user._id, stars, comment);
    res.status(201).json({ stars });
  });

  return router;
}
