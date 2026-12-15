import crypto from 'node:crypto';
import { logger } from '../utils/logger.js';
import { collectConfigProblems } from './validate.js';

const str = (v, d = '') => (v === undefined || v === '' ? d : String(v));
const int = (v, d) => (v !== undefined && v !== '' && Number.isFinite(Number(v)) ? Math.trunc(Number(v)) : d);
const bool = (v, d = false) => (v === undefined || v === '' ? d : ['1', 'true', 'yes', 'on'].includes(String(v).toLowerCase()));

const isProd = str(process.env.NODE_ENV, 'development') === 'production';

let jwtSecret = str(process.env.JWT_SECRET);
if (!jwtSecret) {
  if (isProd) throw new Error('JWT_SECRET must be set in production (see .env.example).');
  jwtSecret = crypto.randomBytes(32).toString('hex');
  logger.warn('JWT_SECRET is not set: using a temporary secret. Logins will be invalidated on every restart.');
} else if (jwtSecret.length < 32 && isProd) {
  throw new Error('JWT_SECRET must be at least 32 characters in production.');
}

export const config = {
  env: str(process.env.NODE_ENV, 'development'),
  isProd,
  port: int(process.env.PORT, 5000),
  mongoUri: str(process.env.MONGODB_URI, 'mongodb://127.0.0.1:27017/labtwin'),
  jwtSecret,
  jwtExpiresIn: str(process.env.JWT_EXPIRES_IN, '8h'),
  corsOrigins: str(process.env.CORS_ORIGIN, 'http://localhost:5173')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  trustProxy: bool(process.env.TRUST_PROXY, false),
  telemetryRetentionDays: Math.max(1, int(process.env.TELEMETRY_RETENTION_DAYS, 30)),
  alertRetentionDays: Math.max(30, int(process.env.ALERT_RETENTION_DAYS, 365)),
  registrationLimitPerHour: Math.max(1, int(process.env.REGISTRATION_LIMIT_PER_HOUR, 30)),
  monitorTickSec: Math.max(5, int(process.env.MONITOR_TICK_SECONDS, 30)),
  admin: {
    email: str(process.env.ADMIN_EMAIL).toLowerCase(),
    password: str(process.env.ADMIN_PASSWORD),
    name: str(process.env.ADMIN_NAME, 'Administrator')
  },
  smtp: {
    host: str(process.env.SMTP_HOST),
    port: int(process.env.SMTP_PORT, 587),
    secure: bool(process.env.SMTP_SECURE, false),
    user: str(process.env.SMTP_USER),
    pass: str(process.env.SMTP_PASS),
    from: str(process.env.SMTP_FROM),
    recipients: str(process.env.ALERT_RECIPIENTS)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    minSeverity: ['info', 'warning', 'critical'].includes(str(process.env.EMAIL_MIN_SEVERITY))
      ? str(process.env.EMAIL_MIN_SEVERITY)
      : 'warning',
    cooldownMinutes: int(process.env.EMAIL_COOLDOWN_MINUTES, 360)
  },
  ml: {
    enabled: bool(process.env.ML_ENABLED, false),
    pythonBin: str(process.env.ML_PYTHON, 'python3'),
    modelDir: str(process.env.ML_MODEL_DIR, '')
  },
  publicUrl: str(process.env.PUBLIC_URL)
};

export const smtpConfigured = () => Boolean(config.smtp.host && config.smtp.from);

const problems = collectConfigProblems(config, process.env);
for (const warning of problems.warnings) logger.warn(`Configuration: ${warning}`);
if (problems.errors.length) throw new Error(`Invalid configuration. Fix .env and restart:\n - ${problems.errors.join('\n - ')}`);
