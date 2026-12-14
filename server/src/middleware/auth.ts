import type { RequestHandler } from 'express';
import type { Role } from '../constants';
import { forbidden, HttpError } from '../lib/errors';
import { verifyAccessToken } from '../lib/tokens';
import { User, type IUser } from '../models';
import { isLockedOut } from '../services/auth';

declare global {
  namespace Express {
    interface Request {
      /** Set by requireAuth. Only read it in routes behind that guard. */
      user: IUser;
      sessionId: string;
    }
  }
}

/** Resolves a token to its account. Reads the database each time, so a suspension bites immediately. */
export async function authenticate(token: string | undefined): Promise<{ user: IUser; sessionId: string }> {
  const claims = token ? verifyAccessToken(token) : null;
  const user = claims && (await User.findById(claims.userId).lean());
  if (!claims || !user) throw new HttpError(401, 'UNAUTHENTICATED', 'Please sign in');
  if (isLockedOut(user)) throw new HttpError(403, 'ACCOUNT_SUSPENDED', 'This account is suspended. Please call us.');
  return { user, sessionId: claims.sessionId };
}

export const requireAuth: RequestHandler = async (req, _res, next) => {
  const [scheme, token] = (req.headers.authorization ?? '').split(' ');
  const { user, sessionId } = await authenticate(scheme === 'Bearer' ? token : undefined);
  req.user = user;
  req.sessionId = sessionId;
  next();
};

export const requireRole =
  (roles: Role[]): RequestHandler =>
  (req, _res, next) => {
    if (!roles.includes(req.user.role)) throw forbidden();
    next();
  };

export const requireActiveRider: RequestHandler = (req, _res, next) => {
  if (req.user.role !== 'rider') throw forbidden();
  if (req.user.status !== 'active') {
    throw new HttpError(403, 'RIDER_NOT_ACTIVE', 'Your rider account is not active');
  }
  next();
};
