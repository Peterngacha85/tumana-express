import type { ErrorRequestHandler, RequestHandler } from 'express';
import { HttpError, notFound } from '../lib/errors';
import { logger } from '../lib/logger';

export const unknownRoute: RequestHandler = () => {
  throw notFound('Route');
};

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details } });
    return;
  }
  // Errors from Express's own body parser (bad JSON, body too large) carry a 4xx status.
  if (typeof err?.status === 'number' && err.status >= 400 && err.status < 500) {
    res.status(err.status).json({ error: { code: 'BAD_REQUEST', message: 'The request could not be read' } });
    return;
  }
  logger.error({ err, method: req.method, path: req.path }, 'unhandled error');
  res.status(500).json({ error: { code: 'INTERNAL', message: 'Something went wrong. Please try again.' } });
};
