import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

const BASE = process.env.LABTWIN_TEST_URL;
const skip = BASE ? false : 'set LABTWIN_TEST_URL (and admin credentials) to run against a live server';
const ADMIN = { email: process.env.LABTWIN_TEST_ADMIN_EMAIL, password: process.env.LABTWIN_TEST_ADMIN_PASSWORD };

async function call(method, path, { token, body } = {}) {
  const res = await fetch(`${BASE}/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

const sample = (tsSec, over = {}) => ({
  ts: tsSec,
  cpu: { percent: 20, freqMhz: 2400 },
  ram: { percent: 40, usedBytes: 4e9, availableBytes: 6e9 },
  swap: { percent: null, usedBytes: 0, totalBytes: 0 },
  disk: {
    percent: 50,
    readBps: 10,
    writeBps: 20,
    partitions: [{ mount: '/', fstype: 'ext4', totalBytes: 1e11, usedBytes: 5e10, freeBytes: 5e10, percent: 50 }]
  },
  net: { sentBps: 1, recvBps: 2 },
  temperature: { status: 'available', maxC: 50, sensors: [] },
  fan: { status: 'not_supported' },
  battery: { status: 'not_supported' },
  uptimeSec: 1000,
  bootTime: tsSec - 1000,
  ...over
});

test('live API: auth, roles, enrollment, telemetry, alerts, revocation', { skip, timeout: 120000 }, async (t) => {
  const state = {};
  const uid = crypto.randomBytes(16).toString('hex');

  await t.test('health reports MongoDB connected', async () => {
    const r = await call('GET', '/health');
    assert.equal(r.status, 200);
    assert.equal(r.json.database, 'connected');
  });

  await t.test('admin signs in; wrong password is refused', async () => {
    assert.ok(ADMIN.email && ADMIN.password, 'admin credentials are required');
    assert.equal((await call('POST', '/auth/login', { body: { email: ADMIN.email, password: 'definitely-wrong' } })).status, 401);
    const r = await call('POST', '/auth/login', { body: ADMIN });
    assert.equal(r.status, 200);
    state.admin = r.json.data.token;
    assert.equal(r.json.data.user.role, 'admin');
  });

  await t.test('new sign-ups are viewers and cannot reach admin or technician endpoints', async () => {
    const email = `it-${crypto.randomUUID()}@example.test`;
    const reg = await call('POST', '/auth/register', { body: { name: 'IT Viewer', email, password: 'correct-horse-9' } });
    assert.equal(reg.status, 201);
    assert.equal(reg.json.data.user.role, 'viewer');
    state.viewer = reg.json.data.token;
    assert.equal((await call('POST', '/enrollments', { token: state.viewer, body: {} })).status, 403);
    assert.equal((await call('GET', '/users', { token: state.viewer })).status, 403);
    assert.equal((await call('GET', '/workstations')).status, 401);
    assert.equal((await call('GET', '/workstations', { token: state.viewer })).status, 200);
  });

  await t.test('enrollment: code works once, same computer never duplicates', async () => {
    const code = await call('POST', '/enrollments', { token: state.admin, body: { maxUses: 2, ttlHours: 1, lab: 'IT Lab' } });
    assert.equal(code.status, 201);
    const hw = { hostname: 'it-host', os: 'Test OS', cpuModel: 'Test CPU', logicalCores: 4, ramTotalBytes: 8e9 };
    assert.equal((await call('POST', '/agent/enroll', { body: { code: 'AAAAA-BBBBB', deviceUid: uid, hardware: hw } })).status, 403);
    const a = await call('POST', '/agent/enroll', { body: { code: code.json.data.code, deviceUid: uid, hardware: hw } });
    assert.equal(a.status, 201);
    const b = await call('POST', '/agent/enroll', { body: { code: code.json.data.code, deviceUid: uid, hardware: hw } });
    assert.equal(b.status, 201);
    assert.equal(a.json.data.workstationId, b.json.data.workstationId, 'same device must map to the same workstation');
    state.id = a.json.data.workstationId;
    state.token = b.json.data.token;
    assert.equal((await call('GET', '/agent/config', { token: a.json.data.token })).status, 401);
    assert.equal((await call('GET', '/agent/config', { token: state.token })).status, 200);
    assert.equal(
      (
        await call('POST', '/agent/enroll', {
          body: { code: code.json.data.code, deviceUid: crypto.randomBytes(16).toString('hex'), hardware: hw }
        })
      ).status,
      403,
      'code is used up'
    );
  });

  await t.test('workstation starts in the waiting state with no data', async () => {
    const r = await call('GET', `/workstations/${state.id}`, { token: state.viewer });
    assert.equal(r.json.data.connection.state, 'waiting');
    assert.equal(r.json.data.latest, null);
    assert.equal(r.json.data.health.score, null);
  });

  await t.test('telemetry: validation, storage, idempotent retry, state becomes online', async () => {
    assert.equal(
      (await call('POST', '/agent/telemetry', { token: state.token, body: { samples: [{ ts: 1, cpu: { percent: 500 } }] } })).status,
      422
    );
    assert.equal((await call('POST', '/agent/telemetry', { body: { samples: [] } })).status, 401);
    const now = Date.now() / 1000;
    const batch = { samples: [sample(now - 120), sample(now - 60), sample(now)] };
    const first = await call('POST', '/agent/telemetry', { token: state.token, body: batch });
    assert.equal(first.status, 202);
    assert.equal(first.json.stored, 3);
    const retry = await call('POST', '/agent/telemetry', { token: state.token, body: batch });
    assert.equal(retry.json.stored, 0);
    assert.equal(retry.json.skipped, 3);
    const w = await call('GET', `/workstations/${state.id}`, { token: state.viewer });
    assert.equal(w.json.data.connection.state, 'online');
    assert.equal(w.json.data.health.status, 'healthy');
    const hist = await call('GET', `/workstations/${state.id}/telemetry?range=1h`, { token: state.viewer });
    assert.ok(hist.json.data.points.length >= 1);
    assert.equal((await call('GET', `/workstations/${state.id}/telemetry?range=bogus`, { token: state.viewer })).status, 422);
  });

  await t.test('sustained overheating raises one critical rule alert; unavailable sensors raise none', async () => {
    const now = Date.now() / 1000;
    const hotAt = (offsetSec, c) => sample(now + offsetSec, { temperature: { status: 'available', maxC: c, sensors: [] } });
    const hot = [hotAt(1, 95), hotAt(31, 96), hotAt(62, 96)];
    const r = await call('POST', '/agent/telemetry', { token: state.token, body: { samples: hot } });
    assert.equal(r.status, 202);
    const alerts = await call('GET', `/alerts?workstationId=${state.id}&status=open`, { token: state.viewer });
    const temp = alerts.json.data.filter((a) => a.rule === 'temp_high');
    assert.equal(temp.length, 1, 'exactly one open overheating alert');
    assert.equal(temp[0].severity, 'critical');
    assert.equal(temp[0].kind, 'rule');
    state.alertId = temp[0].id;
    const w = await call('GET', `/workstations/${state.id}`, { token: state.viewer });
    assert.equal(w.json.data.health.status, 'critical');
    const rec = await call('GET', `/maintenance?workstationId=${state.id}&status=recommended`, { token: state.viewer });
    assert.ok(
      rec.json.data.some((m) => m.sourceRule === 'temp_high'),
      'a rule-based maintenance recommendation was created'
    );
  });

  await t.test('alert workflow respects roles', async () => {
    assert.equal((await call('PATCH', `/alerts/${state.alertId}/acknowledge`, { token: state.viewer })).status, 403);
    assert.equal((await call('PATCH', `/alerts/${state.alertId}/acknowledge`, { token: state.admin })).json.data.status, 'acknowledged');
    assert.equal((await call('PATCH', `/alerts/${state.alertId}/resolve`, { token: state.admin })).json.data.status, 'resolved');
  });

  await t.test('email attempts are recorded in the notification history (skipped when SMTP is not configured)', async () => {
    const r = await call('GET', '/notifications', { token: state.admin });
    assert.equal(r.status, 200);
    assert.ok(
      r.json.data.some((n) => n.workstationId === state.id),
      'a notification record exists for the alert'
    );
  });

  await t.test('agent error report becomes an alert; shutdown marks the computer offline', async () => {
    assert.equal(
      (await call('POST', '/agent/errors', { token: state.token, body: { errors: [{ code: 'collect_failed', message: 'test error' }] } }))
        .status,
      202
    );
    const open = await call('GET', `/alerts?workstationId=${state.id}&status=open`, { token: state.admin });
    assert.ok(open.json.data.some((a) => a.rule === 'agent_error'));
    assert.equal((await call('POST', '/agent/shutdown', { token: state.token })).status, 200);
    assert.equal((await call('GET', `/workstations/${state.id}`, { token: state.admin })).json.data.connection.state, 'offline');
  });

  await t.test('demo workstations are not listed by default', async () => {
    const r = await call('GET', '/workstations', { token: state.admin });
    assert.ok(r.json.data.every((w) => w.isDemo === false));
  });

  await t.test('revoking the credential locks the agent out; deleting cleans up', async () => {
    assert.equal((await call('POST', `/workstations/${state.id}/revoke-token`, { token: state.admin })).status, 200);
    assert.equal((await call('GET', '/agent/config', { token: state.token })).status, 401);
    assert.equal((await call('DELETE', `/workstations/${state.id}`, { token: state.admin })).status, 200);
    assert.equal((await call('GET', `/workstations/${state.id}`, { token: state.admin })).status, 404);
  });
});
