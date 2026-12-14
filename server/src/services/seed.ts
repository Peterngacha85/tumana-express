import bcrypt from 'bcryptjs';
import { env } from '../config/env';
import { User } from '../models';
import { hashPassword } from './auth';
import { getSettings } from './settings';

export interface AdminSeed {
  email: string;
  password: string;
}

/** The main admins, set in `.env` locally and in the Render dashboard in production. */
export const envAdmins = (): AdminSeed[] =>
  [
    { email: env.ADMIN_1_EMAIL.toLowerCase(), password: env.ADMIN_1_PASSWORD },
    { email: env.ADMIN_2_EMAIL.toLowerCase(), password: env.ADMIN_2_PASSWORD },
  ].filter((a) => a.email);

/** Main admins cannot be switched off from the dashboard, so nobody can lock the owner out. */
export const isMainAdmin = (email: string) => envAdmins().some((a) => a.email === email);

/**
 * Creates the main admins and default settings. Passwords are hashed here; only the hash reaches the
 * database. Runs on every start: it applies a changed password and keeps saved prices.
 */
export async function seed(admins: AdminSeed[]): Promise<void> {
  await getSettings();
  for (const { email, password } of admins) {
    if (password.length < 12 || Buffer.byteLength(password) > 72) {
      throw new Error(`The password for ${email} must be between 12 and 72 characters`);
    }
    const existing = await User.findOne({ email }).select('+passwordHash').lean();
    if (!existing) {
      const passwordHash = await hashPassword(password);
      await User.create({ role: 'admin', status: 'active', name: 'Tumana Admin', email, passwordHash });
      continue;
    }
    if (existing.role !== 'admin') throw new Error(`${email} already belongs to a ${existing.role} account`);
    const unchanged = !!existing.passwordHash && (await bcrypt.compare(password, existing.passwordHash));
    if (unchanged && existing.status === 'active') continue;
    await User.updateOne(
      { _id: existing._id },
      { $set: { status: 'active', ...(!unchanged && { passwordHash: await hashPassword(password) }) } },
    );
  }
}
