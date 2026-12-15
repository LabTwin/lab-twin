import mongoose from 'mongoose';
import { config } from './env.js';
import { logger } from '../utils/logger.js';

mongoose.set('strictQuery', true);

let closing = false;

export async function connectDb() {
  try {
    await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 8000 });
  } catch (err) {
    throw new Error(
      `MongoDB connection failed (${config.mongoUri.replace(/\/\/[^@]*@/, '//***@')}): ${err.message}. ` +
        'Start MongoDB or fix MONGODB_URI. The application does not use any other database.'
    );
  }
  mongoose.connection.on('disconnected', () => {
    if (!closing) logger.error('MongoDB disconnected');
  });
  mongoose.connection.on('reconnected', () => logger.info('MongoDB reconnected'));
  logger.info(`MongoDB connected: ${mongoose.connection.name}`);
}

export const dbReady = () => mongoose.connection.readyState === 1;

// Mongoose cannot change a TTL index in place, so adjust it before init() tries to recreate it.
async function syncTtlIndex(model, indexName, seconds) {
  let indexes;
  try {
    indexes = await model.collection.indexes();
  } catch (err) {
    if (err.codeName === 'NamespaceNotFound') return;
    throw err;
  }
  const existing = indexes.find((index) => index.name === indexName);
  if (existing && existing.expireAfterSeconds !== seconds) {
    await mongoose.connection.db.command({
      collMod: model.collection.collectionName,
      index: { name: indexName, expireAfterSeconds: seconds }
    });
    logger.info(`Retention of ${model.collection.collectionName} changed to ${Math.round(seconds / 86400)} days`);
  }
}

export async function prepareDb(models) {
  await syncTtlIndex(models.Alert, 'resolvedAt_1', config.alertRetentionDays * 86400);
  await Promise.all(Object.values(models).map((m) => m.init()));
  try {
    await mongoose.connection.db.command({
      collMod: models.Telemetry.collection.collectionName,
      expireAfterSeconds: config.telemetryRetentionDays * 86400
    });
  } catch (err) {
    logger.warn(`Could not apply telemetry retention (${err.message}). MongoDB 6.0+ is required for time-series collections.`);
  }
}

export async function disconnectDb() {
  closing = true;
  await mongoose.disconnect();
}
