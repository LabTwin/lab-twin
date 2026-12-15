import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hashPassword,
  verifyPassword,
  newEnrollmentCode,
  normalizeCode,
  hashCode,
  newAgentToken,
  sha256
} from '../../backend/src/utils/security.js';
import { validateSample, validateBatch, SampleError } from '../../backend/src/utils/sampleValidator.js';
import { evaluateSamples, sustained, disconnectedAlert } from '../../backend/src/services/alertEngine.js';
import { healthFromAlerts, statusFromScore } from '../../backend/src/services/health.js';
import { computeConnection } from '../../backend/src/services/connection.js';
import { DEFAULT_THRESHOLDS as T } from '../../backend/src/config/defaults.js';
import { bucketMs, rangeSeconds } from '../../backend/src/utils/time.js';
import { wireSample, windowOf } from './helpers.js';

test('password hashing is salted, verifiable and never plaintext', async () => {
  const a = await hashPassword('correct horse battery');
  const b = await hashPassword('correct horse battery');
  assert.notEqual(a, b);
  assert.ok(!a.includes('correct horse'));
  assert.ok(a.startsWith('scrypt$'));
  assert.equal(await verifyPassword(a, 'correct horse battery'), true);
  assert.equal(await verifyPassword(a, 'wrong'), false);
  assert.equal(await verifyPassword('garbage', 'x'), false);
});

test('enrollment codes: format, normalisation, hashing', () => {
  const code = newEnrollmentCode();
  assert.match(code, /^[A-Z2-9]{5}-[A-Z2-9]{5}$/);
  assert.equal(hashCode(code), hashCode(code.toLowerCase().replace('-', ' ')));
  assert.equal(normalizeCode('ab-cd 12'), 'ABCD12');
  const token = newAgentToken();
  assert.ok(token.startsWith('ltd_') && token.length > 40);
  assert.equal(sha256(token).length, 64);
});

test('validator accepts a good sample and converts seconds to ms', () => {
  const now = Date.now();
  const s = validateSample(wireSample({}, now / 1000), { now });
  assert.ok(Math.abs(s.ts - now) < 1500);
  assert.equal(s.temperature.status, 'available');
  assert.equal(s.fan.status, 'not_supported');
  assert.equal(s.fan.rpmMax, null);
  assert.equal(s.battery.percent, null);
});

test('validator rejects bad or fabricated-looking input', () => {
  assert.throws(() => validateSample(wireSample({ cpu: { percent: 140 } })), SampleError);
  assert.throws(() => validateSample(wireSample({ ram: { percent: -1 } })), SampleError);
  assert.throws(() => validateSample(wireSample({}, Date.now() / 1000 + 3600)), /future/);
  assert.throws(() => validateSample({ cpu: {} }), /ts/);
  assert.throws(() => validateSample(wireSample({ temperature: { status: 'fine' } })), /status/);
  assert.throws(() => validateBatch({ samples: [] }), SampleError);
  assert.throws(() => validateBatch({}), SampleError);
});

test('unavailable sensors never carry values; out-of-range readings become sensor_error', () => {
  const none = validateSample(wireSample({ temperature: { status: 'permission_denied', maxC: 99, detail: 'run as admin' } }));
  assert.equal(none.temperature.status, 'permission_denied');
  assert.equal(none.temperature.maxC, null);
  const bad = validateSample(wireSample({ temperature: { status: 'available', maxC: 900 } }));
  assert.equal(bad.temperature.status, 'sensor_error');
  assert.equal(bad.temperature.maxC, null);
  const missing = validateSample(wireSample({ temperature: undefined }));
  assert.equal(missing.temperature.status, 'unavailable');
});

test('batch is returned oldest-first', () => {
  const now = Date.now();
  const out = validateBatch({ samples: [wireSample({}, now / 1000), wireSample({}, now / 1000 - 120)] }, { now });
  assert.ok(out[0].ts < out[1].ts);
});

test('sustained(): needs a long enough trailing run', () => {
  const w = windowOf(6, 60, () => ({ cpu: { percent: 95 } }));
  assert.equal(
    sustained(w, (s) => s.cpu.percent >= 90, 300),
    true
  );
  assert.equal(
    sustained(w, (s) => s.cpu.percent >= 90, 600),
    false
  );
  assert.equal(
    sustained([], () => true, 0),
    false
  );
});

test('a harmless CPU spike does not alert but a sustained one does', () => {
  const spike = windowOf(10, 60, (i) => ({ cpu: { percent: i === 9 ? 99 : 20 } }));
  assert.equal(
    evaluateSamples(spike, T).some((a) => a.rule === 'cpu_high'),
    false
  );
  const busy = windowOf(8, 60, () => ({ cpu: { percent: 93 } }));
  const alerts = evaluateSamples(busy, T).filter((a) => a.rule === 'cpu_high');
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].severity, 'warning');
  assert.equal(alerts[0].kind, 'rule');
  const pegged = windowOf(12, 60, () => ({ cpu: { percent: 99.5 } }));
  assert.equal(evaluateSamples(pegged, T).find((a) => a.rule === 'cpu_high').severity, 'critical');
});

test('memory and disk-space rules', () => {
  const ram = windowOf(5, 60, () => ({ ram: { percent: 96, usedBytes: 1, availableBytes: 1 } }));
  assert.equal(evaluateSamples(ram, T).find((a) => a.rule === 'ram_high').severity, 'critical');
  const disk = windowOf(1, 60, () => ({
    disk: { percent: 96, partitions: [{ mount: 'C:\\', fstype: 'NTFS', totalBytes: 1, usedBytes: 1, freeBytes: 0, percent: 96 }] }
  }));
  const a = evaluateSamples(disk, T).find((x) => x.rule === 'disk_space');
  assert.equal(a.severity, 'critical');
  assert.match(a.message, /C:/);
});

test('temperature: unavailable sensors never alert; real sustained heat does', () => {
  const unavailable = windowOf(6, 60, () => ({ temperature: { status: 'not_supported' } }));
  assert.equal(
    evaluateSamples(unavailable, T).some((a) => a.rule === 'temp_high'),
    false
  );
  const hot = windowOf(4, 60, () => ({ temperature: { status: 'available', maxC: 92 } }));
  assert.equal(evaluateSamples(hot, T).find((a) => a.rule === 'temp_high').severity, 'critical');
  const warm = windowOf(4, 60, () => ({ temperature: { status: 'available', maxC: 83 } }));
  assert.equal(evaluateSamples(warm, T).find((a) => a.rule === 'temp_high').severity, 'warning');
  const one = windowOf(1, 60, () => ({ temperature: { status: 'available', maxC: 95 } }));
  assert.equal(
    evaluateSamples(one, T).some((a) => a.rule === 'temp_high'),
    false,
    'one sample is not "sustained"'
  );
});

test('SMART rules use only readable SMART data', () => {
  const w = windowOf(2, 60);
  const failing = {
    status: 'available',
    passed: false,
    reallocated: 0,
    pending: 0,
    uncorrectable: 0,
    nvmePercentUsed: null,
    nvmeAvailableSpare: null,
    nvmeCriticalWarning: 0
  };
  assert.ok(evaluateSamples(w, T, { smart: failing }).some((a) => a.rule === 'smart_failing' && a.severity === 'critical'));
  assert.equal(
    evaluateSamples(w, T, { smart: { status: 'unavailable' } }).some((a) => a.rule.startsWith('smart')),
    false
  );
  assert.equal(
    evaluateSamples(w, T, { smart: null }).some((a) => a.rule.startsWith('smart')),
    false
  );
  const sectors = { ...failing, passed: true, reallocated: 2 };
  assert.equal(evaluateSamples(w, T, { smart: sectors }).find((a) => a.rule === 'smart_sectors').severity, 'warning');
});

test('healthy machine produces no alerts and a perfect score', () => {
  const alerts = evaluateSamples(windowOf(10, 60), T);
  assert.deepEqual(alerts, []);
  assert.deepEqual(healthFromAlerts(alerts), { score: 100, status: 'healthy', reasons: [] });
});

test('health bands agree with severity', () => {
  assert.equal(healthFromAlerts([{ severity: 'info', title: 'a' }]).status, 'watch');
  assert.equal(healthFromAlerts([{ severity: 'warning', title: 'a' }]).status, 'warning');
  assert.equal(
    healthFromAlerts([
      { severity: 'warning', title: 'a' },
      { severity: 'critical', title: 'b' }
    ]).status,
    'critical'
  );
  assert.equal(healthFromAlerts(new Array(30).fill({ severity: 'critical', title: 'x' })).score, 0);
  assert.equal(statusFromScore(85), 'healthy');
  assert.equal(statusFromScore(44), 'critical');
});

test('connection states: waiting / online / disconnected / offline', () => {
  const now = Date.now();
  const base = { now, intervalSec: 60, thresholds: T };
  assert.equal(computeConnection({ ...base, lastSyncAt: null }), 'waiting');
  assert.equal(computeConnection({ ...base, lastSyncAt: new Date(now - 30e3) }), 'online');
  assert.equal(computeConnection({ ...base, lastSyncAt: new Date(now - 10 * 60e3) }), 'disconnected');
  assert.equal(computeConnection({ ...base, lastSyncAt: new Date(now - 10 * 60e3), shutdownGraceful: true }), 'offline');
});

test('disconnection alert never claims a power cut', () => {
  const a = disconnectedAlert('LAB-PC-01', new Date(Date.now() - 600e3));
  assert.match(a.message, /cause is unknown/);
  assert.match(a.message, /network, power, crash or the agent stopped/);
  assert.doesNotMatch(a.title, /power/i);
  assert.doesNotMatch(a.message, /power (cut|outage|failure) (occurred|happened)|lost power/i);
});

test('time helpers', () => {
  assert.equal(rangeSeconds('24h'), 86400);
  assert.equal(rangeSeconds('nope'), null);
  assert.equal(bucketMs(3600, 1000, 10), 10000);
  assert.equal(bucketMs(30 * 86400, 300, 60), Math.ceil((30 * 86400 * 1000) / 300));
});
