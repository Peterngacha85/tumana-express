import { Session, User } from '../src/models';
import { login, loginWithGoogle, startSession } from '../src/services/auth';
import { envAdmins, seed } from '../src/services/seed';
import { admin, api, clear, customer, freshApi, rider, start, stop, type Account } from './support/harness';

beforeAll(start);
afterAll(stop);
beforeEach(clear);

const person = { name: 'Asha Test', email: 'Asha@Example.com', phone: '0712345678', password: 'long enough' };

describe('email sign-up and login', () => {
  it('signs a customer up, logs in, refreshes and logs out', async () => {
    const app = freshApi();
    const signup = await app.post('/auth/signup').send(person).expect(201);
    expect(signup.body.user).toMatchObject({ role: 'customer', status: 'active', email: 'asha@example.com' });
    expect(JSON.stringify(signup.body)).not.toContain('passwordHash');

    const loggedIn = await app.post('/auth/login').send({ email: person.email, password: person.password }).expect(200);
    const cookie = loggedIn.headers['set-cookie']![0]!;
    expect(cookie).toMatch(/HttpOnly/);

    const refreshed = await app.post('/auth/refresh').set('Cookie', cookie).expect(200);
    await app.get('/me').set('Authorization', `Bearer ${refreshed.body.accessToken}`).expect(200);

    await app.post('/auth/logout').set('Cookie', cookie).expect(204);
    await app.post('/auth/refresh').set('Cookie', cookie).expect(401);
  });

  it('makes riders choose a vehicle and wait for approval', async () => {
    const app = freshApi();
    await app.post('/auth/signup').send({ ...person, role: 'rider' }).expect(400);
    const res = await app.post('/auth/signup').send({ ...person, role: 'rider', vehicleType: 'foot' }).expect(201);
    expect(res.body.user).toMatchObject({ status: 'pending_approval', rider: { vehicleType: 'foot' } });
    await app
      .post('/rider/online')
      .set('Authorization', `Bearer ${res.body.accessToken}`)
      .send({ online: true })
      .expect(403);
  });

  it('does not let anyone sign up as admin', async () => {
    await freshApi().post('/auth/signup').send({ ...person, role: 'admin' }).expect(400);
    expect(await User.countDocuments()).toBe(0);
  });

  it('rejects a duplicate email and a wrong password', async () => {
    const app = freshApi();
    await app.post('/auth/signup').send(person).expect(201);
    await app.post('/auth/signup').send(person).expect(409);
    await app.post('/auth/login').send({ email: person.email, password: 'wrong' }).expect(401);
  });

  it('blocks the sixth attempt from one IP', async () => {
    const app = freshApi();
    for (let i = 0; i < 5; i++) await app.post('/auth/login').send({ email: 'x@example.com', password: 'x' }).expect(401);
    await app.post('/auth/login').send({ email: 'x@example.com', password: 'x' }).expect(429);
  });
});

describe('changing a password', () => {
  it('needs the current one and signs out other devices only', async () => {
    const app = freshApi();
    const here = await app.post('/auth/signup').send(person).expect(201);
    const elsewhere = await app.post('/auth/login').send(person).expect(200);
    const change = (currentPassword: string, newPassword: string) =>
      app.post('/me/password').set('Authorization', `Bearer ${here.body.accessToken}`).send({ currentPassword, newPassword });

    expect((await change('wrong', 'brand new one')).body.error.code).toBe('WRONG_PASSWORD');
    await change(person.password, 'short').expect(400);
    await change(person.password, 'brand new one').expect(204);
    await app.post('/auth/refresh').set('Cookie', here.headers['set-cookie']![0]!).expect(200);
    await app.post('/auth/refresh').set('Cookie', elsewhere.headers['set-cookie']![0]!).expect(401);
    await login('asha@example.com', 'brand new one');
    await expect(login('asha@example.com', person.password)).rejects.toMatchObject({ code: 'BAD_CREDENTIALS' });
  });
});

it('does not count form mistakes as login attempts', async () => {
  const app = freshApi();
  for (let i = 0; i < 8; i++) await app.post('/auth/signup').send({ ...person, phone: '123' }).expect(400);
  await app.post('/auth/signup').send(person).expect(201);
});

it('sends google problems back to the login page', async () => {
  const res = await freshApi().get('/auth/google').expect(302);
  expect(res.headers.location).toContain('/login?error=GOOGLE_NOT_CONFIGURED');
});

describe('google', () => {
  const profile = { googleId: 'g-1', email: 'asha@example.com', name: 'Asha' };

  it('creates a customer, or a rider who still has to pick a vehicle', async () => {
    expect(await loginWithGoogle(profile, 'customer')).toMatchObject({ role: 'customer', status: 'active' });
    const asRider = await loginWithGoogle({ ...profile, googleId: 'g-2', email: 'b@example.com' }, 'rider');
    expect(asRider).toMatchObject({ role: 'rider', status: 'pending_approval' });
    expect(asRider.rider!.vehicleType).toBeUndefined();
  });

  it('locks out whoever set a password on an email they do not own', async () => {
    await freshApi().post('/auth/signup').send(person).expect(201);
    const user = await loginWithGoogle(profile, 'customer');
    expect(await User.countDocuments()).toBe(1);
    expect(await Session.countDocuments({ user: user._id })).toBe(0);
    await expect(login('asha@example.com', person.password)).rejects.toMatchObject({ code: 'BAD_CREDENTIALS' });
  });

  it('never signs an admin in', async () => {
    await admin();
    await User.updateOne({ role: 'admin' }, { email: profile.email });
    await expect(loginWithGoogle(profile, 'customer')).rejects.toMatchObject({ code: 'ADMIN_PASSWORD_ONLY' });
  });

  it('refuses a callback without the matching state cookie', async () => {
    const res = await freshApi().get('/auth/google/callback?state=a&code=b').expect(302);
    expect(res.headers.location).toContain('/login?error=GOOGLE_FAILED');
  });
});

describe('route guards', () => {
  it('returns 401 without a token and 403 for the wrong role, on every area', async () => {
    const [c, r, a] = await Promise.all([customer(), rider(), admin()]);
    for (const path of ['/me', '/orders', '/rider/home', '/admin/orders']) await api().get(path).expect(401);
    for (const path of ['/rider/home', '/admin/orders', '/admin/settings', '/admin/live']) await api(c).get(path).expect(403);
    for (const path of ['/orders', '/admin/riders', '/admin/payments?view=refund_due']) await api(r).get(path).expect(403);
    for (const path of ['/orders', '/rider/home']) await api(a).get(path).expect(403);
  });

  it('shuts a suspended customer out at once, even with a valid token', async () => {
    const [c, a] = await Promise.all([customer(), admin()]);
    await api(c).get('/me').expect(200);
    await api(a).post(`/admin/customers/${c.id}/suspend`).expect(200);
    await api(c).get('/me').expect(403);
  });

  it('does not accept a refresh token as an access token', async () => {
    const c = await customer();
    const { refreshToken } = await startSession((await User.findById(c.id).lean())!);
    await api({ ...c, token: refreshToken }).get('/me').expect(401);
  });
});

describe('admins', () => {
  it('are created from the environment on start, with a changed password applied', async () => {
    await seed(envAdmins());
    await seed(envAdmins());
    expect(await User.countDocuments({ role: 'admin' })).toBe(1);
    const stored = (await User.findOne().select('+passwordHash').lean())!;
    expect(stored.passwordHash).toMatch(/^\$2/);
    expect(await login('owner@example.com', 'owner password 1')).toMatchObject({ role: 'admin' });

    await seed([{ email: 'owner@example.com', password: 'a new password' }]);
    await expect(login('owner@example.com', 'owner password 1')).rejects.toMatchObject({ code: 'BAD_CREDENTIALS' });
    await login('owner@example.com', 'a new password');
    await expect(seed([{ email: 'x@example.com', password: 'short' }])).rejects.toThrow(/between 12 and 72/);
  });

  it('can add admins, who can add admins too', async () => {
    await seed(envAdmins());
    const signIn = async (email: string, password: string) => {
      const user = await login(email, password);
      return { id: user._id, token: (await startSession(user)).accessToken };
    };
    const add = (by: Account, email: string) =>
      api(by).post('/admin/admins', { name: 'New Admin', email, password: 'twelve chars!' });

    const owner = await signIn('owner@example.com', 'owner password 1');
    await add(owner, 'second@example.com').expect(201);
    await add(owner, 'second@example.com').expect(409);
    const second = await signIn('second@example.com', 'twelve chars!');
    await add(second, 'third@example.com').expect(201);
    expect((await api(second).get('/admin/admins').expect(200)).body.admins).toMatchObject([
      { email: 'owner@example.com', isMain: true, isYou: false },
      { email: 'second@example.com', isMain: false, isYou: true },
      { email: 'third@example.com', isMain: false, isYou: false },
    ]);

    // Nobody can lock the owner or themselves out; a removed admin loses access at once.
    expect((await api(second).post(`/admin/admins/${owner.id}/suspend`)).body.error.code).toBe('MAIN_ADMIN');
    expect((await api(second).post(`/admin/admins/${second.id}/suspend`)).body.error.code).toBe('OWN_ACCOUNT');
    await api(owner).post(`/admin/admins/${second.id}/suspend`).expect(200);
    await api(second).get('/admin/admins').expect(403);
    await api(owner).post(`/admin/admins/${second.id}/reactivate`).expect(200);
    await api(second).get('/admin/admins').expect(200);

    for (const outsider of [await customer(), await rider()]) await add(outsider, 'evil@example.com').expect(403);
    expect(await User.exists({ email: 'evil@example.com' })).toBeNull();
  });
});
