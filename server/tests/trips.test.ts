import { AuditLog, LocationPoint, Order, User } from '../src/models';
import { reconcileRiders, sweepSearches } from '../src/services/dispatch';
import { acceptOffer } from '../src/services/orders';
import {
  admin,
  api,
  clear,
  customer,
  NAIROBI,
  next,
  placeOrder,
  rider,
  socketFor,
  start,
  stop,
  THIKA,
  WESTLANDS,
  type Account,
} from './support/harness';

jest.mock('../src/services/routing', () => jest.requireActual('./support/mockRouting'));
jest.mock('../src/services/uploads', () => ({
  ...jest.requireActual('../src/services/uploads'),
  savePhoto: jest.fn(async () => 'https://res.cloudinary.com/test/proof.jpg'),
}));

beforeAll(start);
afterAll(stop);
beforeEach(clear);

const later = (seconds: number) => new Date(Date.now() + seconds * 1000);
const riderDoc = async (r: Account) => (await User.findById(r.id).lean())!.rider!;
const offeredTo = async (orderId: string) => String((await Order.findById(orderId).lean())!.offer?.rider);

async function deliver(r: Account, orderId: string, body: object = { cashCollected: 250 }) {
  const job = api(r);
  await job.post(`/rider/jobs/${orderId}/arrived-at-pickup`).expect(200);
  await job.post(`/rider/jobs/${orderId}/picked-up`).expect(200);
  await job.post(`/rider/jobs/${orderId}/arrived-at-dropoff`).expect(200);
  await job.post(`/rider/jobs/${orderId}/proof`).expect(200);
  return job.post(`/rider/jobs/${orderId}/delivered`, body);
}

it('runs a cash delivery from order to rating, with live tracking', async () => {
  const [c, r, a] = [await customer(), await rider(), await admin()];
  const [cs, rs, as] = [await socketFor(c), await socketFor(r), await socketFor(a)];

  const offer = next(rs, 'job:offer');
  const order = await placeOrder(c);
  expect(order).toMatchObject({ status: 'searching', payment_method: 'cash_on_delivery' });
  const card = await offer;
  expect(card).toMatchObject({ orderId: order.id, price: order.price.total });
  expect(JSON.stringify(card)).not.toContain('+254'); // no contact details before accepting

  expect(await cs.emitWithAck('trip:join', { orderId: order.id })).toEqual({ ok: true });
  const accepted = next(cs, 'trip:update');
  await api(r).post(`/rider/jobs/${order.id}/accept`).expect(200);
  expect(await accepted).toMatchObject({ status: 'accepted' });

  const view = (await api(c).get(`/orders/${order.id}`).expect(200)).body.order;
  expect(view.rider).toMatchObject({ phone: '+254712345678', rating: { average: null, count: 0 } });

  // Moving starts the trip and reaches the customer and the admin.
  const [seenByCustomer, seenByAdmin] = [next(cs, 'trip:location'), next(as, 'rider:location')];
  expect(await rs.emitWithAck('location:update', { lat: NAIROBI.lat, lng: NAIROBI.lng, speed: null })).toEqual({ ok: true });
  expect(await seenByCustomer).toMatchObject({ orderId: order.id, etaSeconds: expect.any(Number) });
  expect(await seenByAdmin).toMatchObject({ riderId: String(r.id), orderId: order.id });
  expect((await Order.findById(order.id).lean())!.status).toBe('heading_to_pickup');

  await api(r).post('/rider/online', { online: false }).expect(409); // not in the middle of a job
  await deliver(r, order.id).then((res) => expect(res.status).toBe(200));

  const done = (await Order.findById(order.id).lean())!;
  expect(done).toMatchObject({ status: 'delivered', payment_status: 'cod_collected', cash: { amount: 250 } });
  expect(done.timeline.map((t) => t.event)).toEqual([
    'searching', 'accepted', 'heading_to_pickup', 'arrived_at_pickup', 'picked_up', 'on_the_way', 'arrived_at_dropoff', 'delivered',
  ]);
  expect(await riderDoc(r)).toMatchObject({ activeOrder: null, deliveryCount: 1 });

  // After delivery the customer gets neither the position nor the phone number.
  const leaked = jest.fn();
  cs.on('trip:location', leaked);
  await new Promise((resolve) => setTimeout(resolve, 1100));
  await rs.emitWithAck('location:update', { lat: NAIROBI.lat, lng: NAIROBI.lng });
  await cs.emitWithAck('trip:join', { orderId: order.id }).then((reply: any) => expect(reply.ok).toBe(false));
  expect(leaked).not.toHaveBeenCalled();
  expect((await api(c).get(`/orders/${order.id}`)).body.order.rider.phone).toBeNull();

  await api(c).post(`/orders/${order.id}/rating`, { stars: 4 }).expect(201);
  await api(c).post(`/orders/${order.id}/rating`, { stars: 1 }).expect(409);
  expect(await riderDoc(r)).toMatchObject({ ratingSum: 4, ratingCount: 1 });

  expect((await api(r).get('/rider/home')).body.today).toEqual({ earnings: order.price.total, deliveries: 1 });
  expect((await api(a).get(`/admin/orders/${order.id}/route-history`)).body.points).toHaveLength(1);
  const { riders } = (await api(a).get('/admin/cash').expect(200)).body;
  expect(riders).toMatchObject([{ id: String(r.id), total: 250, deliveries: [{ id: order.id, price: order.price.total }] }]);
  const handedOver = await api(a).post('/admin/cash/handed-over', { orderIds: [order.id] }).expect(200);
  expect(handedOver.body.amount).toBe(250);
  await api(a).post('/admin/cash/handed-over', { orderIds: [order.id] }).expect(409);
  expect((await api(a).get('/admin/cash')).body.riders).toEqual([]);
  const report = (await api(a).get('/admin/reports').expect(200)).body;
  expect(report.days).toEqual([{ date: expect.any(String), deliveries: 1, revenue: order.price.total }]);
  expect(report.topRiders[0]).toMatchObject({ id: String(r.id), deliveries: 1 });
});

describe('rider steps', () => {
  it('only work in order, and delivery needs the photo and the cash amount', async () => {
    const [c, r] = [await customer(), await rider()];
    const { id } = await placeOrder(c);
    const job = api(r);
    await job.post(`/rider/jobs/${id}/accept`).expect(200);
    await job.post(`/rider/jobs/${id}/picked-up`).expect(409);
    await job.post(`/rider/jobs/${id}/arrived-at-pickup`).expect(200);
    await job.post(`/rider/jobs/${id}/proof`).expect(409);
    await job.post(`/rider/jobs/${id}/picked-up`).expect(200);
    await job.post(`/rider/jobs/${id}/arrived-at-dropoff`).expect(200);
    expect((await job.post(`/rider/jobs/${id}/delivered`, { cashCollected: 1 })).body.error.code).toBe('PROOF_REQUIRED');
    await job.post(`/rider/jobs/${id}/proof`).expect(200);
    expect((await job.post(`/rider/jobs/${id}/delivered`)).body.error.code).toBe('CASH_REQUIRED');
    // A double tap counts once.
    const taps = await Promise.all([1, 2].map(() => job.post(`/rider/jobs/${id}/delivered`, { cashCollected: 1 })));
    expect(taps.map((t) => t.status).sort()).toEqual([200, 409]);
    expect((await riderDoc(r)).deliveryCount).toBe(1);
  });

  it('are closed to other riders', async () => {
    const [c, r] = [await customer(), await rider()];
    const { id } = await placeOrder(c);
    await api(r).post(`/rider/jobs/${id}/accept`).expect(200);
    const other = await rider();
    await api(other).post(`/rider/jobs/${id}/arrived-at-pickup`).expect(404);
    await api(other).get(`/rider/jobs/${id}`).expect(404);
  });
});

it('refuses deliveries on foot beyond 5 km', async () => {
  const c = await customer();
  const far = { address: 'Kasarani', lat: -1.2203, lng: 36.8968 };
  const trip = { pickup: NAIROBI, dropoff: far, packageSize: 'small' };
  const refused = await api(c).post('/orders/estimate', trip).expect(400);
  expect(refused.body.error.code).toBe('TOO_FAR_ON_FOOT');
  await api(c)
    .post('/orders', { ...trip, vehicleType: 'foot', receiver: { name: 'Jane', phone: '0722000111' }, quotedTotal: 1 })
    .expect(400);
  await api(c).post('/orders/estimate', { ...trip, vehicleType: 'motorcycle' }).expect(200);
  await api(c).post('/orders/estimate', { ...trip, dropoff: WESTLANDS }).expect(200);
});

it('does not mind when a rider accepts the same job twice', async () => {
  const [c, r] = [await customer(), await rider()];
  const { id } = await placeOrder(c);
  await api(r).post(`/rider/jobs/${id}/accept`).expect(200);
  await api(r).post(`/rider/jobs/${id}/accept`).expect(200);
  expect((await Order.findById(id).lean())!.timeline.filter((t) => t.event === 'accepted')).toHaveLength(1);
});

it('gives a rider who reloads the offer or the job they were on', async () => {
  const [c, r] = [await customer(), await rider()];
  const { id } = await placeOrder(c);
  const home = async () => (await api(r).get('/rider/home').expect(200)).body;
  const before = await home();
  expect(before.offer.orderId).toBe(id);
  expect(before.offer.secondsLeft).toBeGreaterThan(20);
  expect(before.offer.secondsLeft).toBeLessThanOrEqual(30);
  await api(r).post(`/rider/jobs/${id}/accept`).expect(200);
  expect(await home()).toMatchObject({ offer: null, activeJob: { id, status: 'accepted' }, supportPhone: null });
});

describe('dispatch', () => {
  it('asks the nearest matching rider, then the next one after a decline', async () => {
    const c = await customer();
    const far = await rider(WESTLANDS);
    const near = await rider(NAIROBI);
    await rider(NAIROBI, 'car');
    const { id } = await placeOrder(c);
    expect(await offeredTo(id)).toBe(String(near.id));
    await api(near).post(`/rider/jobs/${id}/decline`).expect(204);
    expect(await offeredTo(id)).toBe(String(far.id));
    await api(near).post(`/rider/jobs/${id}/accept`).expect(409);
  });

  it('skips riders who are offline, busy, out of range or silent', async () => {
    const c = await customer();
    await rider(NAIROBI, 'motorcycle', { isOnline: false });
    await rider(NAIROBI, 'motorcycle', { activeOrder: c.id });
    await rider(NAIROBI, 'motorcycle', { locationAt: later(-600) });
    await rider(THIKA);
    const { id } = await placeOrder(c);
    expect(await offeredTo(id)).toBe('undefined');
  });

  it('moves on when an offer runs out, and gives up after three minutes', async () => {
    const [c, first] = [await customer(), await rider(NAIROBI)];
    const { id } = await placeOrder(c);
    expect(await offeredTo(id)).toBe(String(first.id));
    await sweepSearches(later(31));
    expect(await riderDoc(first)).toMatchObject({ offer: null });
    expect((await Order.findById(id).lean())!).toMatchObject({ status: 'searching', offer: null });
    await sweepSearches(later(181));
    expect((await Order.findById(id).lean())!.status).toBe('no_rider_found');

    // Trying again asks everyone afresh.
    await api(c).post(`/orders/${id}/retry`).expect(200);
    expect(await offeredTo(id)).toBe(String(first.id));
  });

  it('gives one rider only one job when orders arrive together', async () => {
    const r = await rider();
    const customers = await Promise.all(Array.from({ length: 4 }, () => customer()));
    await Promise.all(customers.map((c) => placeOrder(c)));
    expect(await Order.countDocuments({ 'offer.rider': r.id })).toBe(1);
  });

  it('lets only one side win when accepting and cancelling collide', async () => {
    for (let i = 0; i < 5; i++) {
      await clear();
      const [c, r] = [await customer(), await rider()];
      const { id } = await placeOrder(c);
      await Promise.all([
        acceptOffer(id, r.id).catch(() => null),
        api(c).post(`/orders/${id}/cancel`).expect(204),
      ]);
      expect((await Order.findById(id).lean())!.status).toBe('cancelled');
      expect(await riderDoc(r)).toMatchObject({ activeOrder: null, offer: null });
    }
  });

  it('frees a rider left busy by a crash', async () => {
    const stuck = await rider(NAIROBI, 'motorcycle', { activeOrder: (await customer()).id });
    await reconcileRiders();
    expect((await riderDoc(stuck)).activeOrder).toBeNull();
  });
});

describe('long distance', () => {
  it('is not dispatched until an admin marks it paid', async () => {
    const [c, r, a] = [await customer(), await rider(), await admin()];
    await api(a).patch('/admin/settings', { adminPhone: '0700111222' }).expect(200);
    const estimate = await api(c).post('/orders/estimate', { pickup: NAIROBI, dropoff: THIKA, packageSize: 'medium' });
    expect(estimate.body.prepayment.phone).toBe('+254700111222');

    const order = await placeOrder(c, THIKA);
    expect(order).toMatchObject({ status: 'awaiting_payment', payment_method: 'prepaid_manual' });
    await sweepSearches();
    expect(await offeredTo(order.id)).toBe('undefined');
    await api(r).post(`/rider/jobs/${order.id}/accept`).expect(409);

    await api(a).post(`/admin/orders/${order.id}/mark-paid`).expect(200);
    await api(a).post(`/admin/orders/${order.id}/mark-paid`).expect(409);
    expect(await offeredTo(order.id)).toBe(String(r.id));
    await api(r).post(`/rider/jobs/${order.id}/accept`).expect(200);
    await deliver(r, order.id, {}).then((res) => expect(res.status).toBe(200));
    expect((await Order.findById(order.id).lean())!).toMatchObject({ payment_status: 'paid', status: 'delivered' });
  });

  it('lists a paid order that was cancelled as a refund due', async () => {
    const [c, a] = [await customer(), await admin()];
    const order = await placeOrder(c, THIKA);
    await api(a).post(`/admin/orders/${order.id}/mark-paid`).expect(200);
    await api(c).post(`/orders/${order.id}/cancel`).expect(204);
    const due = async () => (await api(a).get('/admin/payments?view=refund_due').expect(200)).body.orders;
    expect(await due()).toHaveLength(1);
    await api(a).post(`/admin/orders/${order.id}/mark-refunded`).expect(204);
    await api(a).post(`/admin/orders/${order.id}/mark-refunded`).expect(409);
    expect(await due()).toHaveLength(0);
  });
});

describe('cancelling', () => {
  it('is free for two minutes, flagged late afterwards, and admin-only after pickup', async () => {
    const [c, r, a] = [await customer(), await rider(), await admin()];
    const { id } = await placeOrder(c);
    await api(r).post(`/rider/jobs/${id}/accept`).expect(200);
    await Order.updateOne({ _id: id }, { acceptedAt: later(-121) });
    await api(c).post(`/orders/${id}/cancel`).expect(204);
    expect((await Order.findById(id).lean())!.cancellation).toMatchObject({ by: 'customer', late: true });

    const second = await placeOrder(c);
    await api(r).post(`/rider/jobs/${second.id}/accept`).expect(200);
    await api(r).post(`/rider/jobs/${second.id}/arrived-at-pickup`).expect(200);
    await api(r).post(`/rider/jobs/${second.id}/picked-up`).expect(200);
    await api(c).post(`/orders/${second.id}/cancel`).expect(409);
    await api(a).post(`/admin/orders/${second.id}/cancel`, { reason: 'Parcel damaged' }).expect(204);
    expect((await riderDoc(r)).activeOrder).toBeNull();
  });
});

describe('privacy', () => {
  it('hides orders from other customers, over HTTP and sockets', async () => {
    const [c, stranger] = [await customer(), await customer()];
    const { id } = await placeOrder(c);
    await api(stranger).get(`/orders/${id}`).expect(404);
    await api(stranger).post(`/orders/${id}/cancel`).expect(404);
    const reply = await (await socketFor(stranger)).emitWithAck('trip:join', { orderId: id });
    expect(reply).toMatchObject({ ok: false, error: { code: 'NOT_FOUND' } });
  });

  it('rejects sockets without a valid token, and locations from offline riders', async () => {
    await expect(socketFor({ id: null as never, token: 'nope' })).rejects.toThrow('UNAUTHENTICATED');
    const offline = await rider(NAIROBI, 'motorcycle', { isOnline: false });
    const reply = await (await socketFor(offline)).emitWithAck('location:update', { lat: -1.28, lng: 36.8 });
    expect(reply.error.code).toBe('NOT_ONLINE');
    expect(await LocationPoint.countDocuments()).toBe(0);
  });
});

describe('admin', () => {
  it('approves, rejects with a reason, and suspends riders, and logs it', async () => {
    const a = await admin();
    const r = await rider(NAIROBI, 'foot', { isOnline: false });
    await User.updateOne({ _id: r.id }, { status: 'pending_approval' });

    await api(a).post(`/admin/riders/${r.id}/reject`, { reason: 'Blurry photo' }).expect(200);
    expect((await api(r).get('/me')).body.user.rider.rejectionReason).toBe('Blurry photo');
    expect((await api(a).get('/admin/riders/pending')).body.users).toHaveLength(0);
    await api(r).patch('/me', { name: 'Better Name' }).expect(200);
    expect((await api(a).get('/admin/riders/pending')).body.users).toHaveLength(1);

    await api(a).post(`/admin/riders/${r.id}/approve`).expect(200);
    await api(r).post('/rider/online', { online: true }).expect(200);
    await api(r).patch('/me', { vehicleType: 'car' }).expect(403);
    await api(a).post(`/admin/riders/${r.id}/suspend`).expect(200);
    await api(r).post('/rider/online', { online: true }).expect(403);
    expect((await riderDoc(r)).isOnline).toBe(false);
    expect((await AuditLog.find().sort({ _id: 1 }).lean()).map((e) => e.action)).toEqual([
      'rider.reject', 'rider.approve', 'rider.suspend',
    ]);
  });

  it('finds trips by code, name, local phone number, status and day', async () => {
    const [a, c, other] = [await admin(), await customer({ name: 'Wanjiku Mwangi', phone: '+254799888777' }), await customer()];
    const order = await placeOrder(c);
    await placeOrder(other);
    const code = (await Order.findById(order.id).lean())!.code;
    const ids = async (query: string) =>
      (await api(a).get(`/admin/orders?${query}`).expect(200)).body.orders.map((o: { id: string }) => o.id);
    for (const search of [code.slice(3).toLowerCase(), 'wanjiku', '0799 888', '%2B254799']) {
      expect(await ids(`search=${search}`)).toEqual([order.id]);
    }
    expect(await ids('search=nobody.*')).toEqual([]);
    expect(await ids('status=searching')).toHaveLength(2);
    expect(await ids('status=delivered')).toEqual([]);
    expect(await ids('to=2020-01-01')).toEqual([]);
  });

  it('lists customers with their number of orders, and refuses odd report ranges', async () => {
    const [a, busy, quiet] = [await admin(), await customer({ name: 'Busy Person' }), await customer({ name: 'Quiet Person' })];
    await placeOrder(busy);
    await placeOrder(busy);
    const { users, total } = (await api(a).get('/admin/customers').expect(200)).body;
    expect(total).toBe(2);
    expect(Object.fromEntries(users.map((u: any) => [u.id, u.orderCount]))).toEqual({ [String(busy.id)]: 2, [String(quiet.id)]: 0 });
    await api(a).get('/admin/reports?from=2026-02-01&to=2026-01-01').expect(400);
    await api(a).get('/admin/reports?from=0002-01-01&to=2026-01-01').expect(400);
    await api(a).get('/admin/reports?from=2026-01-01&to=2026-02-01').expect(200);
  });

  it('changes prices for new estimates but never for an existing order', async () => {
    const [c, a] = [await customer(), await admin()];
    const trip = { pickup: NAIROBI, dropoff: WESTLANDS, packageSize: 'medium', vehicleType: 'motorcycle' };
    const before = await placeOrder(c);
    await api(a).patch('/admin/settings', { pricing: { motorcycle: { baseFee: 1000, perKm: 50 } } }).expect(200);
    const { price } = (await api(c).post('/orders/estimate', trip)).body;
    expect(price.total).toBe(before.price.total + 850);
    expect((await api(c).get(`/orders/${before.id}`)).body.order.price.total).toBe(before.price.total);

    // Confirming at the old price is refused instead of silently charging more.
    const stale = await api(c).post('/orders', {
      ...trip,
      receiver: { name: 'Jane', phone: '0722000111' },
      quotedTotal: before.price.total,
    });
    expect(stale.body.error).toMatchObject({ code: 'PRICE_CHANGED', details: { total: price.total } });

    await api(a).patch('/admin/settings', { codMaxKm: 1 }).expect(200);
    expect((await api(c).post('/orders/estimate', trip)).body.payment_method).toBe('prepaid_manual');
    const { pricing } = (await api(a).get('/admin/settings')).body.settings;
    expect(pricing.foot).toEqual({ baseFee: 100, perKm: 30 });
  });
});

it('tells admins about new orders and riders, and the customer what happened', async () => {
  const [c, r, a] = [await customer(), await rider(), await admin()];
  const [cs, as] = [await socketFor(c), await socketFor(a)];

  const waiting = next(as, 'rider:pending');
  const signup = { role: 'rider', name: 'New Rider', email: 'new@example.com', phone: '0722000333', password: 'good password' };
  const { body } = await api().post('/auth/signup', { ...signup, vehicleType: 'car' }).expect(201);
  expect(await waiting).toEqual({ riderId: body.user.id });

  const placed = next(as, 'order:new');
  const order = await placeOrder(c);
  expect(await placed).toMatchObject({ orderId: order.id, code: expect.stringMatching(/^TX-/), status: 'searching' });
  await api(r).post(`/rider/jobs/${order.id}/accept`).expect(200);
  const arrived = next(cs, 'trip:update');
  await api(r).post(`/rider/jobs/${order.id}/arrived-at-pickup`).expect(200);
  expect(await arrived).toMatchObject({ event: 'arrived_at_pickup' });
  const cancelled = next(cs, 'trip:update');
  await api(a).post(`/admin/orders/${order.id}/cancel`, { reason: 'Road closed' }).expect(204);
  expect(await cancelled).toMatchObject({ status: 'cancelled', event: 'cancelled', cancelledBy: 'admin' });

  const far = await placeOrder(c, THIKA);
  const paid = next(cs, 'order:paid');
  await api(a).post(`/admin/orders/${far.id}/mark-paid`).expect(200);
  expect(await paid).toEqual({ orderId: far.id });
});
