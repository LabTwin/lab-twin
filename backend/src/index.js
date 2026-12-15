import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { config } from './config/env.js';
import { connectDb, prepareDb, disconnectDb } from './config/db.js';
import * as models from './models/index.js';
import { createApp } from './app.js';
import { ensureAdmin } from './services/bootstrap.js';
import { startMonitor, stopMonitor } from './services/monitorService.js';
import { logger } from './utils/logger.js';

function closeServer(server) {
  return new Promise((resolve) => {
    server.close(resolve);
    // Idle keep-alive connections would otherwise hold shutdown open for about five seconds.
    setInterval(() => server.closeIdleConnections(), 250).unref();
  });
}

function createShutdown(server) {
  let stopping = false;
  return async (signal) => {
    if (stopping) return;
    stopping = true;
    logger.info(`${signal} received, shutting down`);
    setTimeout(() => {
      logger.error('Shutdown took too long, forcing exit');
      process.exit(1);
    }, 10_000).unref();
    try {
      stopMonitor();
      await closeServer(server);
      await disconnectDb();
      process.exit(0);
    } catch (err) {
      logger.error('Error during shutdown', err);
      process.exit(1);
    }
  };
}

async function main() {
  await connectDb();
  await prepareDb(models);
  await ensureAdmin();

  const app = createApp();
  const certFile = process.env.TLS_CERT_FILE,
    keyFile = process.env.TLS_KEY_FILE;
  const server =
    certFile && keyFile
      ? https.createServer({ cert: fs.readFileSync(certFile), key: fs.readFileSync(keyFile) }, app)
      : http.createServer(app);
  server.on('error', (err) => {
    logger.error(
      err.code === 'EADDRINUSE'
        ? `Port ${config.port} is already in use. Stop the other program or change PORT in .env.`
        : `Server error: ${err.message}`
    );
    process.exit(1);
  });
  server.listen(config.port, () => {
    logger.info(`LabTwin API listening on ${certFile ? 'https' : 'http'}://localhost:${config.port}`);
    if (config.isProd && !certFile && process.env.REQUIRE_HTTPS !== 'true')
      logger.warn('Production without TLS: put the API behind an HTTPS reverse proxy or set TLS_CERT_FILE/TLS_KEY_FILE.');
  });
  startMonitor();

  const stop = createShutdown(server);
  process.on('SIGINT', () => stop('SIGINT'));
  process.on('SIGTERM', () => stop('SIGTERM'));
}

main().catch((err) => {
  logger.error(err.message);
  process.exit(1);
});
