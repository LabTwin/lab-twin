import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { config } from './config/env.js';
import routes from './routes/index.js';
import { apiLimiter } from './middleware/rateLimits.js';
import { requireDb, notFoundHandler, errorHandler } from './middleware/errorHandler.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const requireHttps = process.env.REQUIRE_HTTPS === 'true';

// Responses hold private lab data and must not sit in shared browser caches.
const noStore = (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
};

export function createApp() {
  const app = express();
  if (config.trustProxy) app.set('trust proxy', 1);
  app.disable('x-powered-by');

  if (requireHttps) {
    app.use((req, res, next) =>
      req.secure || req.path === '/api/health' ? next() : res.status(400).json({ ok: false, message: 'HTTPS is required' })
    );
  }

  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          'upgrade-insecure-requests': requireHttps ? [] : null,
          'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          'font-src': ["'self'", 'https://fonts.gstatic.com'],
          'img-src': ["'self'", 'data:']
        }
      },
      strictTransportSecurity: config.isProd
    })
  );
  app.use(
    cors({
      origin: config.corsOrigins,
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Agent-Version', 'X-LabTwin-Client']
    })
  );
  app.use('/api/agent', express.json({ limit: '1mb' }));
  app.use(express.json({ limit: '100kb' }));

  app.use('/api', noStore, apiLimiter, requireDb, routes);
  app.use('/api', notFoundHandler);

  const dist = process.env.FRONTEND_DIST || path.resolve(here, '../../frontend/dist');
  if (fs.existsSync(path.join(dist, 'index.html'))) {
    app.use('/assets', express.static(path.join(dist, 'assets'), { maxAge: '1y', immutable: true }));
    app.use(express.static(dist));
    app.get(/^(?!\/api(\/|$)).*/, (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  }

  app.use(errorHandler);
  return app;
}
