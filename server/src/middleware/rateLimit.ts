import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env';
import { HttpError } from '../lib/errors';

const tooMany = (message: string) => () => {
  throw new HttpError(429, 'RATE_LIMITED', message);
};

/** Sign-up and login, per IP. Built per app instance so each has its own counters. */
export const authLimiter = () =>
  rateLimit({
    windowMs: env.RATE_LIMIT_AUTH_WINDOW_MIN * 60_000,
    limit: env.RATE_LIMIT_AUTH_MAX,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: tooMany('Too many attempts. Please wait a few minutes and try again.'),
  });

/** Guessing the current password from a phone left signed in, per user. Applies to admins too. */
export const passwordLimiter = () =>
  rateLimit({
    windowMs: env.RATE_LIMIT_AUTH_WINDOW_MIN * 60_000,
    limit: env.RATE_LIMIT_AUTH_MAX,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: (req) => String(req.user._id),
    handler: tooMany('Too many attempts. Please wait a few minutes and try again.'),
  });

/** Everything behind requireAuth, per user. Admins are not limited. */
export const apiLimiter = () =>
  rateLimit({
    windowMs: 60_000,
    limit: env.RATE_LIMIT_API_PER_MIN,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: (req) => String(req.user._id),
    skip: (req) => req.user.role === 'admin',
    handler: tooMany('Too many requests. Please slow down.'),
  });
