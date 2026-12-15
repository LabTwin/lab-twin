import test from 'node:test';
import assert from 'node:assert/strict';
import { collectConfigProblems } from '../../backend/src/config/validate.js';

const base = () => ({
  isProd: false,
  port: 5000,
  jwtExpiresIn: '8h',
  mongoUri: 'mongodb://127.0.0.1:27017/labtwin',
  corsOrigins: ['http://localhost:5173'],
  trustProxy: false,
  telemetryRetentionDays: 30,
  alertRetentionDays: 365,
  smtp: { host: '', from: '' }
});
const check = (over = {}, env = {}) => collectConfigProblems({ ...base(), ...over }, env);
const has = (list, text) => list.some((m) => m.includes(text));

test('a normal development configuration has no errors', () => {
  assert.deepEqual(check().errors, []);
});

test('JWT_EXPIRES_IN: units are accepted, bare numbers and nonsense are refused', () => {
  for (const ok of ['30m', '8h', '1d', '2 days']) assert.deepEqual(check({ jwtExpiresIn: ok }).errors, [], ok);
  assert.ok(has(check({ jwtExpiresIn: '3600' }).errors, 'only 3 second'));
  assert.ok(has(check({ jwtExpiresIn: 'abc' }).errors, 'not a valid duration'));
});

test('typed-but-ignored values are reported instead of silently replaced by defaults', () => {
  assert.ok(has(check({}, { PORT: 'abc' }).errors, 'PORT must be a number'));
  assert.ok(has(check({}, { TRUST_PROXY: 'maybe' }).errors, 'TRUST_PROXY must be true or false'));
  assert.deepEqual(check({}, { PORT: '5000', TRUST_PROXY: 'yes' }).errors, []);
});

test('PORT and retention ranges', () => {
  assert.ok(has(check({ port: 70000 }).errors, 'PORT must be between'));
  assert.ok(has(check({ telemetryRetentionDays: 99999 }).errors, 'TELEMETRY_RETENTION_DAYS is too large'));
});

test('REQUIRE_HTTPS: exact text only, and never without a way to see HTTPS', () => {
  assert.ok(has(check({}, { REQUIRE_HTTPS: '1' }).errors, 'exactly true or false'));
  assert.ok(has(check({}, { REQUIRE_HTTPS: 'true' }).errors, 'every request would be refused'));
  assert.deepEqual(check({ trustProxy: true }, { REQUIRE_HTTPS: 'true' }).errors, []);
  assert.deepEqual(check({}, { REQUIRE_HTTPS: 'true', TLS_CERT_FILE: 'a', TLS_KEY_FILE: 'b' }).errors, []);
});

test('TLS files must come as a pair', () => {
  assert.ok(has(check({}, { TLS_CERT_FILE: 'a' }).errors, 'both TLS_CERT_FILE and TLS_KEY_FILE'));
});

test('MONGODB_URI scheme', () => {
  assert.ok(has(check({ mongoUri: 'localhost:27017' }).errors, 'MONGODB_URI must start with'));
  assert.deepEqual(check({ mongoUri: 'mongodb+srv://u:p@cluster.example.net/labtwin' }).errors, []);
});

test('production warnings: no database credentials, localhost CORS', () => {
  const w = check({ isProd: true }).warnings;
  assert.ok(has(w, 'no credentials'));
  assert.ok(has(w, 'CORS_ORIGIN still lists localhost'));
  assert.deepEqual(
    check({ isProd: true, mongoUri: 'mongodb://u:p@db:27017/labtwin', corsOrigins: ['https://lab.example.edu'] }).warnings,
    []
  );
});

test('SMTP host without a sender address is flagged', () => {
  assert.ok(has(check({ smtp: { host: 'smtp.x.edu', from: '' } }).warnings, 'SMTP_FROM is empty'));
});
