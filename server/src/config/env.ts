import dotenv from 'dotenv';
import { z } from 'zod';

if (process.env.NODE_ENV !== 'test') dotenv.config({ quiet: true });

const list = (fallback: string) =>
  z
    .string()
    .default(fallback)
    .transform((v) => v.split(',').map((s) => s.trim()).filter(Boolean));

const duration = (fallback: string) =>
  z
    .string()
    .default(fallback)
    .refine((v) => /^\d+[smhd]$/.test(v), 'use a duration such as 15m or 30d');

const optional = z.string().trim().default('');

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().default(5000),
    HOST: z.string().default('0.0.0.0'),
    TIMEZONE: z.string().default('Africa/Nairobi'),
    LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
    TRUST_PROXY: z.coerce.number().int().min(0).default(0),

    FRONTEND_URL: z.url().default('http://localhost:5173'),
    PUBLIC_API_URL: z.url().default('http://localhost:5000'),
    WEBSOCKET_ORIGIN: list('http://localhost:5173'),
    CORS_ORIGINS: list('http://localhost:5173'),

    MONGODB_URI: z.string().regex(/^mongodb(\+srv)?:\/\//, 'must start with mongodb:// or mongodb+srv://'),

    JWT_ACCESS_SECRET: z.string().min(1),
    JWT_REFRESH_SECRET: z.string().min(1),
    JWT_ACCESS_EXPIRES: duration('15m'),
    JWT_REFRESH_EXPIRES: duration('30d'),
    BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(10),

    GOOGLE_CLIENT_ID: optional,
    GOOGLE_CLIENT_SECRET: optional,
    GOOGLE_CALLBACK_URL: z.url().default('http://localhost:5000/auth/google/callback'),

    ADMIN_1_EMAIL: optional,
    ADMIN_1_PASSWORD: optional,
    ADMIN_2_EMAIL: optional,
    ADMIN_2_PASSWORD: optional,

    CLOUDINARY_CLOUD_NAME: optional,
    CLOUDINARY_API_KEY: optional,
    CLOUDINARY_API_SECRET: optional,
    CLOUDINARY_FOLDER: z.string().default('tumana-express'),

    MAX_UPLOAD_MB: z.coerce.number().positive().default(5),
    ALLOWED_IMAGE_TYPES: list('image/jpeg,image/png,image/webp'),

    RATE_LIMIT_AUTH_WINDOW_MIN: z.coerce.number().positive().default(15),
    RATE_LIMIT_AUTH_MAX: z.coerce.number().int().positive().default(5),
    RATE_LIMIT_API_PER_MIN: z.coerce.number().int().positive().default(100),

    CASH_ON_DELIVERY_MAX_KM: z.coerce.number().min(0).default(20),
    MIN_FARE_KES: z.coerce.number().min(0).default(150),

    DISTANCE_PROVIDER: z.literal('osrm').default('osrm'),
    OSRM_URL: z.url().default('https://router.project-osrm.org'),
    GEOCODER_URL: z.url().default('https://photon.komoot.io'),
  })
  .superRefine((env, ctx) => {
    if (env.JWT_ACCESS_SECRET === env.JWT_REFRESH_SECRET) {
      ctx.addIssue({ code: 'custom', path: ['JWT_REFRESH_SECRET'], message: 'must differ from JWT_ACCESS_SECRET' });
    }
    if (env.NODE_ENV !== 'production') return;
    for (const key of ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET'] as const) {
      if (env[key].length < 32 || env[key].startsWith('change_me')) {
        ctx.addIssue({ code: 'custom', path: [key], message: 'must be a random value of at least 32 characters' });
      }
    }
  });

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  // Names and reasons only: never print the values.
  const problems = parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n');
  throw new Error(`Invalid environment (check server/.env):\n${problems}`);
}

export const env = parsed.data;
export const isProduction = env.NODE_ENV === 'production';
