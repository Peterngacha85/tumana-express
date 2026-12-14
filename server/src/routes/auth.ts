import { randomBytes, timingSafeEqual } from 'node:crypto';
import { Router, type CookieOptions, type ErrorRequestHandler, type RequestHandler, type Response } from 'express';
import { z } from 'zod';
import { VEHICLE_TYPES } from '../constants';
import { env, isProduction } from '../config/env';
import { HttpError } from '../lib/errors';
import { logger } from '../lib/logger';
import { durationMs } from '../lib/tokens';
import { name, parse, password, phone } from '../lib/validation';
import { authLimiter } from '../middleware/rateLimit';
import type { IUser } from '../models';
import { endSession, login, loginWithGoogle, refreshSession, signup, startSession } from '../services/auth';
import { googleConsentUrl, googleProfile } from '../services/google';
import { userView } from '../services/views';

const REFRESH_COOKIE = 'tumana_refresh';
const STATE_COOKIE = 'tumana_oauth';

// `lax` works because the app and the API share the site tumanaexpress.com. Serving the API from
// *.onrender.com instead would make browsers drop this cookie.
const cookie: CookieOptions = { httpOnly: true, secure: isProduction, sameSite: 'lax', path: '/auth' };

const email = z.string().trim().toLowerCase().pipe(z.email('Enter a valid email'));
const signupSchema = z
  .object({
    role: z.enum(['customer', 'rider']).default('customer'),
    name,
    email,
    phone,
    password: password(8),
    vehicleType: z.enum(VEHICLE_TYPES).optional(),
  })
  .refine((v) => v.role !== 'rider' || v.vehicleType, { path: ['vehicleType'], message: 'Choose a vehicle type' });
const loginSchema = z.object({ email, password: z.string().min(1, 'Enter your password') });
const stateSchema = z.object({ state: z.string(), role: z.enum(['customer', 'rider']) });

async function signIn(res: Response, user: IUser): Promise<string> {
  const { accessToken, refreshToken } = await startSession(user);
  res.cookie(REFRESH_COOKIE, refreshToken, { ...cookie, maxAge: durationMs(env.JWT_REFRESH_EXPIRES) });
  return accessToken;
}

/** Checks the form before the rate limiter runs, so typing mistakes do not use up the few attempts. */
const checkBody =
  (schema: z.ZodType): RequestHandler =>
  (req, _res, next) => {
    req.body = parse(schema, req.body);
    next();
  };

/** The browser itself opens /google, so problems have to end on a page, not on raw JSON. */
const backToLogin: ErrorRequestHandler = (err, _req, res, _next) => {
  if (!(err instanceof HttpError)) logger.error({ err }, 'google sign-in failed');
  res.redirect(`${env.FRONTEND_URL}/login?error=${err instanceof HttpError ? err.code : 'GOOGLE_FAILED'}`);
};

export function authRoutes(): Router {
  const router = Router();
  const limit = authLimiter();

  router.post('/signup', checkBody(signupSchema), limit, async (req, res) => {
    const user = await signup(req.body as z.output<typeof signupSchema>);
    res.status(201).json({ accessToken: await signIn(res, user), user: userView(user) });
  });

  router.post('/login', checkBody(loginSchema), limit, async (req, res) => {
    const input = req.body as z.output<typeof loginSchema>;
    const user = await login(input.email, input.password);
    res.json({ accessToken: await signIn(res, user), user: userView(user) });
  });

  router.post('/refresh', async (req, res) => {
    const { accessToken, user } = await refreshSession(req.cookies[REFRESH_COOKIE]);
    res.json({ accessToken, user: userView(user) });
  });

  router.post('/logout', async (req, res) => {
    await endSession(req.cookies[REFRESH_COOKIE]);
    res.clearCookie(REFRESH_COOKIE, cookie);
    res.status(204).end();
  });

  /** `?role=rider` makes a new account a rider account. Existing accounts keep their role. */
  router.get('/google', limit, (req, res) => {
    const role = req.query.role === 'rider' ? 'rider' : 'customer';
    const state = randomBytes(24).toString('hex');
    const url = googleConsentUrl(state);
    res.cookie(STATE_COOKIE, JSON.stringify({ state, role }), { ...cookie, maxAge: 10 * 60_000 });
    res.redirect(url);
  });

  /** Ends on the frontend, which then calls /auth/refresh. No token ever appears in a URL. */
  router.get('/google/callback', async (req, res, next) => {
    const saved = readState(req.cookies[STATE_COOKIE]);
    res.clearCookie(STATE_COOKIE, cookie);
    try {
      const { state, code } = req.query;
      if (!saved || typeof state !== 'string' || typeof code !== 'string' || !sameText(state, saved.state)) {
        throw new HttpError(400, 'GOOGLE_FAILED', 'Google sign-in was cancelled or expired');
      }
      await signIn(res, await loginWithGoogle(await googleProfile(code), saved.role));
      res.redirect(`${env.FRONTEND_URL}/auth/callback`);
    } catch (err) {
      backToLogin(err, req, res, next);
    }
  });
  router.use('/google', backToLogin);

  return router;
}

function readState(raw: unknown) {
  try {
    return stateSchema.parse(JSON.parse(String(raw)));
  } catch {
    return null;
  }
}

const sameText = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
