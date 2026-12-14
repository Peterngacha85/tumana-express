import webpush from 'web-push';
import { Order, PushSubscription, Session, User } from '../src/models';
import { isPushEndpoint } from '../src/services/push';
import { admin, api, clear, customer, NAIROBI, placeOrder, rider, start, stop, type Account } from './support/harness';

jest.mock('../src/services/routing', () => jest.requireActual('./support/mockRouting'));

const send = jest.spyOn(webpush, 'sendNotification').mockResolvedValue({ statusCode: 201, body: '', headers: {} });

beforeAll(start);
afterAll(stop);
beforeEach(async () => {
  await clear();
  send.mockClear();
});

const subscription = (name: string) => ({
  endpoint: `https://fcm.googleapis.com/fcm/send/${name}`,
  keys: { p256dh: 'p'.repeat(87), auth: 'a'.repeat(22) },
});
const subscribe = (who: Account, name: string) => api(who).post('/me/push', subscription(name)).expect(204);
const sentTo = (name: string) =>
  send.mock.calls.filter(([to]) => to.endpoint.endsWith('/' + name)).map(([, body]) => JSON.parse(String(body)));
const until = async (check: () => boolean) => {
  for (let i = 0; i < 100 && !check(); i++) await new Promise((r) => setTimeout(r, 20));
  expect(check()).toBe(true);
};
const minutesAgo = (n: number) => new Date(Date.now() - n * 60_000);
const offeredTo = async (id: string) => String((await Order.findById(id).lean())!.offer?.rider);

it('tells admins, the rider and the customer, without phone numbers', async () => {
  const [c, r, a] = [await customer(), await rider(), await admin()];
  await Promise.all([subscribe(c, 'c'), subscribe(r, 'r'), subscribe(a, 'a')]);
  const { id } = await placeOrder(c);
  await until(() => sentTo('r').length === 1 && sentTo('a').length === 1);
  expect(sentTo('r')[0]).toMatchObject({ title: expect.stringMatching(/^New job: KES/), url: '/rider' });
  expect(sentTo('a')[0]).toMatchObject({ title: 'New delivery request', url: `/admin/trips/${id}` });
  await api(r).post(`/rider/jobs/${id}/accept`).expect(200);
  await until(() => sentTo('c').length === 1);
  expect(sentTo('c')[0]).toMatchObject({ title: 'We found a rider', url: `/trips/${id}` });
  expect(JSON.stringify(send.mock.calls)).not.toContain('+254');
});

it('asks a rider with a locked phone after the live ones, and only for half an hour', async () => {
  const c = await customer();
  const locked = await rider(NAIROBI, 'motorcycle', { locationAt: minutesAgo(10) });
  const noPush = await rider(NAIROBI, 'motorcycle', { locationAt: minutesAgo(10) });
  const gone = await rider(NAIROBI, 'motorcycle', { locationAt: minutesAgo(45) });
  await subscribe(locked, 'locked');
  await subscribe(gone, 'gone');
  const live = await rider({ lat: -1.2676, lng: 36.8108 });

  const { id } = await placeOrder(c);
  expect(await offeredTo(id)).toBe(String(live.id));
  await api(live).post(`/rider/jobs/${id}/decline`).expect(204);
  expect(await offeredTo(id)).toBe(String(locked.id));
  const { offer } = (await User.findById(locked.id).lean())!.rider!;
  expect(offer!.expiresAt.getTime() - Date.now()).toBeGreaterThan(50_000);
  await api(locked).post(`/rider/jobs/${id}/decline`).expect(204);
  expect(await offeredTo(id)).toBe('undefined');
  expect(noPush.id).toBeDefined();
});

it('stops when someone signs out, switches it off, or removes it in the browser', async () => {
  const [c, a] = [await customer(), await admin()];
  await subscribe(a, 'a');
  await Session.deleteMany({ user: a.id });
  const first = await placeOrder(c);
  await new Promise((r) => setTimeout(r, 300));
  expect(send).not.toHaveBeenCalled();

  const b = await admin();
  await subscribe(b, 'a'); // the same browser, now used by someone else
  expect(await PushSubscription.countDocuments()).toBe(1);
  send.mockRejectedValueOnce(Object.assign(new Error('gone'), { statusCode: 410 }));
  await api(c).post(`/orders/${first.id}/cancel`, {}).expect(204);
  await placeOrder(c);
  await until(() => send.mock.calls.length === 1);
  await new Promise((r) => setTimeout(r, 200));
  expect(await PushSubscription.countDocuments()).toBe(0);

  await subscribe(b, 'a');
  await api(b).post('/me/push/off', { endpoint: subscription('a').endpoint }).expect(204);
  expect(await PushSubscription.countDocuments()).toBe(0);
});

it('notifies admins once per waiting rider, and the rider of the decision', async () => {
  const a = await admin();
  await subscribe(a, 'a');
  const person = { role: 'rider', vehicleType: 'car', name: 'New Rider', email: 'n@example.com', phone: '0722000333', password: 'good password' };
  const { body } = await api().post('/auth/signup', person).expect(201);
  const r = { id: body.user.id, token: body.accessToken } as Account;
  await subscribe(r, 'r');
  await api(r).patch('/me', { name: 'Newer Rider' }).expect(200);
  await api(a).post(`/admin/riders/${r.id}/reject`, { reason: 'Photo is not clear' }).expect(200);
  await until(() => sentTo('r').length === 1);
  expect(sentTo('r')[0].body).toBe('Photo is not clear');
  expect(sentTo('a')).toHaveLength(1);
  await api(r).patch('/me', { name: 'Newest Rider' }).expect(200);
  await until(() => sentTo('a').length === 2);
  await api(a).post(`/admin/riders/${r.id}/approve`).expect(200);
  await until(() => sentTo('r').some((m) => m.title === 'You are approved'));
});

it('only sends to the push services of browsers', async () => {
  expect(isPushEndpoint('https://web.push.apple.com/abc')).toBe(true);
  expect(isPushEndpoint('https://updates.push.services.mozilla.com/wpush/v2/x')).toBe(true);
  expect(isPushEndpoint('https://wns2-par02p.notify.windows.com/w/?token=x')).toBe(true);
  for (const bad of ['http://fcm.googleapis.com/x', 'https://fcm.googleapis.com.evil.com/x', 'https://localhost/x', 'https://evilpush.apple.com/x', 'https://fcm.googleapis.com:22/x', 'x']) {
    expect(isPushEndpoint(bad)).toBe(false);
  }
  await api(await customer()).post('/me/push', { ...subscription('x'), endpoint: 'https://10.0.0.1/x' }).expect(400);
});
