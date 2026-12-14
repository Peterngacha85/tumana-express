import { OAuth2Client } from 'google-auth-library';
import { env } from '../config/env';
import { HttpError } from '../lib/errors';
import type { GoogleProfile } from './auth';

function client(): OAuth2Client {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
    throw new HttpError(503, 'GOOGLE_NOT_CONFIGURED', 'Google sign-in is not set up yet');
  }
  return new OAuth2Client({
    clientId: env.GOOGLE_CLIENT_ID,
    clientSecret: env.GOOGLE_CLIENT_SECRET,
    redirectUri: env.GOOGLE_CALLBACK_URL,
  });
}

export const googleConsentUrl = (state: string) =>
  client().generateAuthUrl({ scope: ['openid', 'email', 'profile'], state, prompt: 'select_account' });

export async function googleProfile(code: string): Promise<GoogleProfile> {
  const google = client();
  const { tokens } = await google.getToken(code);
  const ticket = await google.verifyIdToken({ idToken: tokens.id_token ?? '', audience: env.GOOGLE_CLIENT_ID });
  const payload = ticket.getPayload();
  if (!payload?.email || !payload.email_verified) {
    throw new HttpError(403, 'EMAIL_NOT_VERIFIED', 'Your Google email address is not verified');
  }
  return {
    googleId: payload.sub,
    email: payload.email.toLowerCase(),
    name: payload.name ?? payload.email.split('@')[0]!,
    photoUrl: payload.picture,
  };
}
