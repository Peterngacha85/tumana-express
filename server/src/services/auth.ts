import bcrypt from 'bcryptjs';
import type { Types } from 'mongoose';
import type { Role, VehicleType } from '../constants';
import { env } from '../config/env';
import { conflict, HttpError, isDuplicateKey } from '../lib/errors';
import { durationMs, signAccessToken, signRefreshToken, verifyGoogleTicket, verifyRefreshToken } from '../lib/tokens';
import { Session, User, type IUser } from '../models';
import { disconnectSession, disconnectUser } from '../realtime/events';
import { announceWaitingRider } from './announce';

export type SelfSignupRole = Exclude<Role, 'admin'>;

export const hashPassword = (password: string) => bcrypt.hash(password, env.BCRYPT_ROUNDS);

/** Fields a brand-new account starts with. Riders wait for approval, customers can order at once. */
const newAccount = (role: SelfSignupRole, vehicleType?: VehicleType) =>
  role === 'rider'
    ? { role, status: 'pending_approval' as const, rider: { vehicleType } }
    : { role, status: 'active' as const };

export interface SignupInput {
  role: SelfSignupRole;
  name: string;
  email: string;
  phone: string;
  password: string;
  vehicleType?: VehicleType;
}

export async function signup(input: SignupInput): Promise<IUser> {
  const { role, vehicleType, password, ...rest } = input;
  try {
    const user = await User.create({
      ...rest,
      ...newAccount(role, vehicleType),
      passwordHash: await hashPassword(password),
    });
    const created = user.toObject();
    if (role === 'rider') announceWaitingRider(created);
    return created;
  } catch (err) {
    if (isDuplicateKey(err)) throw conflict('EMAIL_TAKEN', 'An account with this email already exists');
    throw err;
  }
}

const suspendedError = () => new HttpError(403, 'ACCOUNT_SUSPENDED', 'This account is suspended. Please call us.');

/** Suspended riders may still sign in to see their status; they just cannot work. */
export const isLockedOut = (user: Pick<IUser, 'role' | 'status'>) =>
  user.status === 'suspended' && user.role !== 'rider';

// Compared against when the email is unknown, so response time does not reveal which emails exist.
const dummyHash = bcrypt.hashSync('no such account', env.BCRYPT_ROUNDS);

export async function login(email: string, password: string): Promise<IUser> {
  const user = await User.findOne({ email }).select('+passwordHash').lean();
  const matches = await bcrypt.compare(password, user?.passwordHash ?? dummyHash);
  if (!user?.passwordHash || !matches) {
    throw new HttpError(401, 'BAD_CREDENTIALS', 'Wrong email or password. If you signed up with Google, use the Google button.');
  }
  if (isLockedOut(user)) throw suspendedError();
  return user;
}

export interface GoogleProfile {
  googleId: string;
  email: string;
  name: string;
  photoUrl?: string;
}

/** Signs in with a Google account whose email Google has verified, creating the account if it is new. */
export async function loginWithGoogle(profile: GoogleProfile, role: SelfSignupRole): Promise<IUser> {
  const existing = await User.findOne({ $or: [{ googleId: profile.googleId }, { email: profile.email }] }).lean();

  if (!existing) {
    const user = await User.create({ ...profile, emailVerified: true, ...newAccount(role) });
    return user.toObject();
  }
  if (existing.role === 'admin') {
    throw new HttpError(403, 'ADMIN_PASSWORD_ONLY', 'Admins sign in with email and password');
  }
  if (isLockedOut(existing)) throw suspendedError();
  if (existing.googleId === profile.googleId) return existing;
  if (existing.googleId) throw conflict('EMAIL_TAKEN', 'This email is linked to another Google account');

  // First Google sign-in on a password account. We never verified that email, so whoever set the
  // password may not own it. Google has now proved who does: drop the password and other sessions.
  await revokeSessions(existing._id);
  return User.findByIdAndUpdate(
    existing._id,
    {
      $set: { googleId: profile.googleId, emailVerified: true, photoUrl: existing.photoUrl ?? profile.photoUrl },
      $unset: { passwordHash: 1 },
    },
    { returnDocument: 'after' },
  )
    .orFail()
    .lean();
}

/** The last step of signing in with Google, done by the website itself. */
export async function userFromGoogleTicket(ticket: string, verifier: string): Promise<IUser> {
  const userId = verifyGoogleTicket(ticket, verifier);
  const user = userId && (await User.findById(userId).lean());
  if (!user) throw new HttpError(400, 'GOOGLE_FAILED', 'Google sign-in did not finish. Please try again.');
  if (isLockedOut(user)) throw suspendedError();
  return user;
}

export async function startSession(user: IUser) {
  const session = await Session.create({
    user: user._id,
    expiresAt: new Date(Date.now() + durationMs(env.JWT_REFRESH_EXPIRES)),
  });
  const claims = { userId: String(user._id), sessionId: String(session._id) };
  return { accessToken: signAccessToken(claims), refreshToken: signRefreshToken(claims) };
}

export async function refreshSession(refreshToken: string | undefined) {
  const expired = () => new HttpError(401, 'SESSION_EXPIRED', 'Please sign in again');
  const claims = refreshToken ? verifyRefreshToken(refreshToken) : null;
  if (!claims) throw expired();
  const [session, user] = await Promise.all([
    Session.findOne({ _id: claims.sessionId, user: claims.userId }).lean(),
    User.findById(claims.userId).lean(),
  ]);
  if (!session || !user) throw expired();
  if (isLockedOut(user)) throw suspendedError();
  return { accessToken: signAccessToken(claims), user };
}

export async function endSession(refreshToken: string | undefined): Promise<void> {
  const claims = refreshToken ? verifyRefreshToken(refreshToken) : null;
  if (!claims) return;
  await Session.deleteOne({ _id: claims.sessionId });
  disconnectSession(claims.sessionId);
}

/** Changes a password and signs out every other device. */
export async function changePassword(user: IUser, sessionId: string, current: string, next: string): Promise<void> {
  const stored = await User.findById(user._id).select('+passwordHash').orFail().lean();
  if (!stored.passwordHash) throw conflict('GOOGLE_ACCOUNT', 'You sign in with Google, so there is no password to change');
  if (!(await bcrypt.compare(current, stored.passwordHash))) {
    throw new HttpError(400, 'WRONG_PASSWORD', 'Your current password is not right');
  }
  await User.updateOne({ _id: user._id }, { $set: { passwordHash: await hashPassword(next) } });
  await revokeSessions(user._id, sessionId);
}

export async function revokeSessions(userId: Types.ObjectId, exceptSession?: string): Promise<void> {
  await Session.deleteMany({ user: userId, ...(exceptSession && { _id: { $ne: exceptSession } }) });
  disconnectUser(userId);
}
