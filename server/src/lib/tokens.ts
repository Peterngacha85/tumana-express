import { createHash } from 'node:crypto';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { env } from '../config/env';

export interface TokenClaims {
  userId: string;
  sessionId: string;
}

const UNIT_MS = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 } as const;
export const durationMs = (value: string): number =>
  Number(value.slice(0, -1)) * UNIT_MS[value.slice(-1) as keyof typeof UNIT_MS];

function sign(claims: TokenClaims, secret: string, expiresIn: string): string {
  const options: SignOptions = {
    algorithm: 'HS256',
    subject: claims.userId,
    expiresIn: expiresIn as SignOptions['expiresIn'],
  };
  return jwt.sign({ sid: claims.sessionId }, secret, options);
}

function verify(token: string, secret: string): TokenClaims | null {
  try {
    const payload = jwt.verify(token, secret, { algorithms: ['HS256'] });
    if (typeof payload === 'string' || !payload.sub || typeof payload.sid !== 'string') return null;
    return { userId: payload.sub, sessionId: payload.sid };
  } catch {
    return null;
  }
}

/**
 * Hands a Google sign-in from the API's address over to the website. It sits in the address bar for a moment,
 * so on its own it is worthless: it only works together with the secret of the browser that started (PKCE).
 */
export const signGoogleTicket = (userId: string, challenge: string) =>
  jwt.sign({ challenge }, env.JWT_ACCESS_SECRET, { algorithm: 'HS256', subject: userId, audience: 'google', expiresIn: '2m' });

/** The user the ticket is for, or null. */
export function verifyGoogleTicket(ticket: string, verifier: string): string | null {
  try {
    const payload = jwt.verify(ticket, env.JWT_ACCESS_SECRET, { algorithms: ['HS256'], audience: 'google' });
    const challenge = createHash('sha256').update(verifier).digest('base64url');
    return typeof payload !== 'string' && payload.sub && payload.challenge === challenge ? payload.sub : null;
  } catch {
    return null;
  }
}

export const signAccessToken = (c: TokenClaims) => sign(c, env.JWT_ACCESS_SECRET, env.JWT_ACCESS_EXPIRES);
export const verifyAccessToken = (t: string) => verify(t, env.JWT_ACCESS_SECRET);
export const signRefreshToken = (c: TokenClaims) => sign(c, env.JWT_REFRESH_SECRET, env.JWT_REFRESH_EXPIRES);
export const verifyRefreshToken = (t: string) => verify(t, env.JWT_REFRESH_SECRET);
