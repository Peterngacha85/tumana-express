import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import mongoose from 'mongoose';
import { env } from './config/env';
import { requireAuth } from './middleware/auth';
import { errorHandler, unknownRoute } from './middleware/error';
import { apiLimiter } from './middleware/rateLimit';
import { adminRoutes } from './routes/admin';
import { authRoutes } from './routes/auth';
import { meRoutes } from './routes/me';
import { orderRoutes } from './routes/orders';
import { placeRoutes } from './routes/places';
import { riderRoutes } from './routes/rider';

export function createApp(): Express {
  const app = express();
  app.set('trust proxy', env.TRUST_PROXY);
  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGINS, credentials: true }));
  app.use(express.json({ limit: '50kb' }));
  app.use(cookieParser());

  app.get('/health', (_req, res) => {
    const ok = mongoose.connection.readyState === mongoose.ConnectionStates.connected;
    res.status(ok ? 200 : 503).json({ ok });
  });

  app.use('/auth', authRoutes());

  const signedIn = [requireAuth, apiLimiter()];
  app.use('/me', signedIn, meRoutes());
  app.use('/orders', signedIn, orderRoutes());
  app.use('/places', signedIn, placeRoutes());
  app.use('/rider', signedIn, riderRoutes());
  app.use('/admin', signedIn, adminRoutes());

  app.use(unknownRoute);
  app.use(errorHandler);
  return app;
}
