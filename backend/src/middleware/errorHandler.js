import { HttpError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';
import { dbReady } from '../config/db.js';

export const notFoundHandler = (req, _res, next) => next(new HttpError(404, `No route for ${req.method} ${req.path}`));

export function requireDb(req, res, next) {
  if (req.path === '/health') return next();
  if (!dbReady())
    return res
      .status(503)
      .json({ ok: false, message: 'MongoDB is not connected. The service is temporarily unavailable.', code: 'DB_UNAVAILABLE' });
  next();
}

export function errorHandler(err, req, res, _next) {
  if (err instanceof HttpError)
    return res.status(err.status).json({ ok: false, message: err.message, details: err.details, code: err.code });
  if (err?.name === 'ValidationError')
    return res.status(400).json({ ok: false, message: 'Validation failed', details: Object.values(err.errors).map((e) => e.message) });
  if (err?.name === 'CastError') return res.status(400).json({ ok: false, message: 'Invalid identifier' });
  if (err?.code === 11000) return res.status(409).json({ ok: false, message: 'That record already exists' });
  if (err?.type === 'entity.parse.failed') return res.status(400).json({ ok: false, message: 'Request body is not valid JSON' });
  if (err?.type === 'entity.too.large') return res.status(413).json({ ok: false, message: 'Request body too large' });
  logger.error(`${req.method} ${req.originalUrl} failed`, err);
  res.status(500).json({ ok: false, message: 'Internal server error' });
}
