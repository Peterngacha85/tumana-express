import { createHash } from 'node:crypto';
import { clear, freshApi, start, stop } from './support/harness';

jest.mock('../src/services/google', () => ({
  googleConsentUrl: (state: string) => `https://accounts.google.com/?state=${state}`,
  googleProfile: async () => ({ googleId: 'g-1', email: 'rider@example.com', name: 'Google Rider' }),
}));

beforeAll(start);
afterAll(stop);
beforeEach(clear);

const verifier = 'a-secret-that-never-leaves-the-browser';
const challenge = createHash('sha256').update(verifier).digest('base64url');

async function comeBack() {
  const app = freshApi();
  const left = await app.get(`/auth/google?role=rider&challenge=${challenge}`).expect(302);
  const state = new URL(left.headers.location!).searchParams.get('state');
  const back = await app
    .get(`/auth/google/callback?state=${state}&code=x`)
    .set('Cookie', left.headers['set-cookie']![0]!)
    .expect(302);
  expect(back.headers.location).toContain('/auth/callback#ticket=');
  return { app, ticket: back.headers.location!.split('#ticket=')[1]! };
}

it('hands a Google sign-in over to the browser that started it', async () => {
  const { app, ticket } = await comeBack();
  const { body, headers } = await app.post('/auth/google-finish').send({ ticket, verifier }).expect(200);
  expect(body.user).toMatchObject({ role: 'rider', status: 'pending_approval', email: 'rider@example.com' });
  await app.get('/me').set('Authorization', `Bearer ${body.accessToken}`).expect(200);
  await app.post('/auth/refresh').set('Cookie', headers['set-cookie']![0]!).expect(200);
});

it('refuses the ticket from any other browser, and as a token', async () => {
  const { app, ticket } = await comeBack();
  const stolen = { ticket, verifier: 'some-other-secret-of-the-same-length!!' };
  expect((await app.post('/auth/google-finish').send(stolen).expect(400)).body.error.code).toBe('GOOGLE_FAILED');
  await app.get('/me').set('Authorization', `Bearer ${ticket}`).expect(401);
  await app.get('/auth/google?role=rider').expect(302).expect('location', /login\?error=/);
});
