import jwt from 'jsonwebtoken';

const NUMBER_VARS = [
  'PORT',
  'SMTP_PORT',
  'TELEMETRY_RETENTION_DAYS',
  'ALERT_RETENTION_DAYS',
  'MONITOR_TICK_SECONDS',
  'EMAIL_COOLDOWN_MINUTES',
  'REGISTRATION_LIMIT_PER_HOUR'
];
const BOOLEAN_VARS = ['TRUST_PROXY', 'SMTP_SECURE', 'ML_ENABLED'];
const BOOLEAN_WORDS = /^(1|0|true|false|yes|no|on|off)$/i;
const MAX_RETENTION_DAYS = 3650;

const isSet = (value) => value !== undefined && value !== '';

// A bare number in a string is read as milliseconds: '3600' would mean 3 seconds.
function tokenLifetimeSec(expiresIn) {
  try {
    const { exp, iat } = jwt.decode(jwt.sign({}, 'x', { expiresIn }));
    return exp - iat;
  } catch {
    return null;
  }
}

export function collectConfigProblems(cfg, env = {}) {
  const errors = [];
  const warnings = [];

  for (const name of NUMBER_VARS) {
    if (isSet(env[name]) && !Number.isFinite(Number(env[name]))) errors.push(`${name} must be a number (got "${env[name]}").`);
  }
  for (const name of BOOLEAN_VARS) {
    if (isSet(env[name]) && !BOOLEAN_WORDS.test(env[name])) errors.push(`${name} must be true or false (got "${env[name]}").`);
  }
  // app.js enforces HTTPS only for the exact text 'true'; '1' would silently do nothing.
  if (isSet(env.REQUIRE_HTTPS) && !['true', 'false'].includes(env.REQUIRE_HTTPS)) {
    errors.push(`REQUIRE_HTTPS must be exactly true or false (got "${env.REQUIRE_HTTPS}").`);
  }

  if (!Number.isInteger(cfg.port) || cfg.port < 1 || cfg.port > 65535) errors.push(`PORT must be between 1 and 65535 (got ${cfg.port}).`);
  if (cfg.telemetryRetentionDays > MAX_RETENTION_DAYS)
    errors.push(`TELEMETRY_RETENTION_DAYS is too large (maximum ${MAX_RETENTION_DAYS}).`);
  if (cfg.alertRetentionDays > MAX_RETENTION_DAYS) errors.push(`ALERT_RETENTION_DAYS is too large (maximum ${MAX_RETENTION_DAYS}).`);
  if (!/^mongodb(\+srv)?:\/\//.test(cfg.mongoUri)) errors.push('MONGODB_URI must start with mongodb:// or mongodb+srv://.');

  const lifetime = tokenLifetimeSec(cfg.jwtExpiresIn);
  if (lifetime === null)
    errors.push(`JWT_EXPIRES_IN "${cfg.jwtExpiresIn}" is not a valid duration. Use a unit, for example 30m, 8h or 1d.`);
  else if (lifetime < 60) errors.push(`JWT_EXPIRES_IN "${cfg.jwtExpiresIn}" means only ${lifetime} second(s). Add a unit, for example 8h.`);

  const hasCert = isSet(env.TLS_CERT_FILE);
  const hasKey = isSet(env.TLS_KEY_FILE);
  if (hasCert !== hasKey)
    errors.push('Set both TLS_CERT_FILE and TLS_KEY_FILE, or neither. With only one, the server would silently use plain HTTP.');
  if (env.REQUIRE_HTTPS === 'true' && !cfg.trustProxy && !(hasCert && hasKey)) {
    errors.push(
      'REQUIRE_HTTPS=true needs TRUST_PROXY=true (behind an HTTPS proxy) or TLS_CERT_FILE and TLS_KEY_FILE. Otherwise every request would be refused.'
    );
  }

  if (cfg.smtp.host && !cfg.smtp.from) warnings.push('SMTP_HOST is set but SMTP_FROM is empty, so e-mail stays disabled.');
  if (cfg.isProd) {
    if (!/^mongodb(\+srv)?:\/\/[^/]*@/.test(cfg.mongoUri)) warnings.push('MONGODB_URI has no credentials. Turn on MongoDB authentication.');
    if (cfg.corsOrigins.some((origin) => /localhost|127\.0\.0\.1/.test(origin)))
      warnings.push('CORS_ORIGIN still lists localhost. Set it to the real address of the web app.');
  }
  return { errors, warnings };
}
