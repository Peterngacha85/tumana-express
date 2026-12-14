import { z } from 'zod';
import { HttpError } from './errors';

export function parse<T extends z.ZodType>(schema: T, input: unknown): z.output<T> {
  const result = schema.safeParse(input ?? {});
  if (result.success) return result.data;
  const fields = result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
  throw new HttpError(400, 'VALIDATION', fields[0]?.message ?? 'Invalid input', fields);
}

export const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');

/** Accepts 07…, 01…, 254… or a full international number, and stores +254…. */
export const phone = z
  .string()
  .transform((v) => v.replace(/[\s()-]/g, ''))
  .transform((v) => v.replace(/^0(?=[17]\d{8}$)/, '+254').replace(/^254(?=[17]\d{8}$)/, '+254'))
  .refine((v) => /^\+\d{10,15}$/.test(v) && (!v.startsWith('+254') || /^\+254[17]\d{8}$/.test(v)), 'Enter a valid phone number');

export const name = z.string().trim().min(2, 'Enter a name').max(80);

export const password = (min: number) =>
  z
    .string()
    .min(min, `Use at least ${min} characters`)
    .refine((v) => Buffer.byteLength(v) <= 72, 'Use a shorter password'); // bcrypt ignores anything past 72 bytes

export const pagination = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};

/** Search text goes into a regex, so strip its special meaning. */
export const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
