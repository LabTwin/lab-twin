import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { Client, skip, signInAdmin } from './liveClient.js';

const hardware = { hostname: 'hardening-host', os: 'Test OS', cpuModel: 'Test CPU', logicalCores: 2, ramTotalBytes: 4e9 };

test('live API hardening: input handling, clearing fields, settings, analytics, errors', { skip, timeout: 120000 }, async (t) => {
  const admin = await signInAdmin();
  const call = (method, path, options = {}) => admin.client.call(method, path, { token: admin.token, ...options });
  const state = {};

  await t.test('an enrollment code survives a failed attempt and is consumed once per success', async () => {
    const code = (await call('POST', '/enrollments', { body: { maxUses: 1, ttlHours: 1, lab: 'Hardening Lab', note: 'temp' } })).json.data;
    const anon = new Client();
    const bad = await anon.call('POST', '/agent/enroll', { body: { code: code.code, deviceUid: 'too-short', hardware } });
    assert.equal(bad.status, 422);
    const good = await anon.call('POST', '/agent/enroll', {
      body: { code: code.code, deviceUid: crypto.randomBytes(16).toString('hex'), hardware }
    });
    assert.equal(good.status, 201);
    state.id = good.json.data.workstationId;
    state.agentToken = good.json.data.token;
    const second = await anon.call('POST', '/agent/enroll', {
      body: { code: code.code, deviceUid: crypto.randomBytes(16).toString('hex'), hardware }
    });
    assert.equal(second.status, 403);
    const listed = (await call('GET', '/enrollments')).json.data.find((e) => e.id === code.id);
    assert.equal(listed.uses, 1);
  });

  await t.test('notes, lab and descriptions can be cleared, not just changed', async () => {
    const set = await call('PATCH', `/workstations/${state.id}`, { body: { notes: 'row 3, left monitor flickers', lab: 'Room 12' } });
    assert.equal(set.json.data.notes, 'row 3, left monitor flickers');
    const cleared = await call('PATCH', `/workstations/${state.id}`, { body: { notes: '', lab: '' } });
    assert.equal(cleared.status, 200);
    assert.equal(cleared.json.data.notes, '');
    assert.equal(cleared.json.data.lab, 'Unassigned');
    const task = await call('POST', '/maintenance', { body: { workstationId: state.id, title: 'Clean fans', description: 'dusty' } });
    assert.equal(task.status, 201);
    const edited = await call('PATCH', `/maintenance/${task.json.data.id}`, { body: { description: '' } });
    assert.equal(edited.json.data.description, '');
    state.task = task.json.data.id;
  });

  await t.test('maintenance workflow enforces order and dates', async () => {
    const id = state.task;
    assert.equal((await call('PATCH', `/maintenance/${id}`, { body: { status: 'completed' } })).status, 422);
    assert.equal((await call('PATCH', `/maintenance/${id}`, { body: { status: 'scheduled' } })).status, 422);
    const when = new Date(Date.now() + 86400e3).toISOString();
    const scheduled = await call('PATCH', `/maintenance/${id}`, { body: { status: 'scheduled', scheduledFor: when } });
    assert.equal(scheduled.json.data.status, 'scheduled');
    const done = await call('PATCH', `/maintenance/${id}`, { body: { status: 'completed', completionNotes: 'cleaned and tested' } });
    assert.equal(done.json.data.status, 'completed');
    assert.ok(done.json.data.technician, 'the completing user is recorded');
    assert.equal((await call('PATCH', `/maintenance/${id}`, { body: { title: 'edit after completion' } })).status, 422);
  });

  await t.test('settings: nonsense is refused with reasons, valid changes apply and restore', async () => {
    const current = (await call('GET', '/settings')).json.data;
    const longSustain = structuredClone(current.thresholds);
    longSustain.cpu.warnSustainSec = 5000;
    const refused = await call('PUT', '/settings', { body: { thresholds: longSustain } });
    assert.equal(refused.status, 422);
    assert.ok(refused.json.details.some((d) => /cpu warning sustain/.test(d)));

    const inverted = structuredClone(current.thresholds);
    inverted.battery.critHealthPercent = 90;
    assert.equal((await call('PUT', '/settings', { body: { thresholds: inverted } })).status, 422);
    assert.equal((await call('PUT', '/settings', { body: { emailEnabled: 'false' } })).status, 422);
    assert.equal((await call('PUT', '/settings', { body: { notifyEmails: ['not-an-email'] } })).status, 422);

    const tweaked = structuredClone(current.thresholds);
    tweaked.cpu.warnPercent = 85;
    const saved = await call('PUT', '/settings', { body: { thresholds: tweaked } });
    assert.equal(saved.status, 200);
    assert.equal(saved.json.data.thresholds.cpu.warnPercent, 85);
    const restored = await call('PUT', '/settings', { body: { thresholds: current.thresholds } });
    assert.equal(restored.json.data.thresholds.cpu.warnPercent, current.thresholds.cpu.warnPercent);
  });

  await t.test('analytics endpoints answer and reject unknown ranges', async () => {
    const dash = await call('GET', '/analytics/dashboard');
    assert.equal(dash.status, 200);
    assert.ok(Number.isInteger(dash.json.data.totals.registered));
    const fleet = await call('GET', '/analytics/fleet?range=24h');
    assert.equal(fleet.status, 200);
    const again = await call('GET', '/analytics/fleet?range=24h');
    assert.deepEqual(again.json, fleet.json, 'the cached answer is identical');
    assert.equal((await call('GET', '/analytics/fleet?range=forever')).status, 422);
  });

  await t.test('errors are JSON, never stack traces', async () => {
    const unknown = await call('GET', '/definitely-not-a-route');
    assert.equal(unknown.status, 404);
    assert.equal(unknown.json.ok, false);
    const broken = await call('POST', '/auth/login', { raw: '{"email": ' });
    assert.equal(broken.status, 400);
    assert.equal(broken.json.message, 'Request body is not valid JSON');
    const huge = await call('POST', '/auth/login', { raw: JSON.stringify({ email: 'a@b.co', password: 'x'.repeat(3_000_000) }) });
    assert.equal(huge.status, 413);
    assert.equal((await call('GET', '/workstations/not-a-real-id')).status, 404);
    assert.equal((await call('PATCH', '/alerts/not-an-object-id/acknowledge')).status, 400);
  });

  await t.test('maintenance rejects operator objects and malformed technician ids', async () => {
    const base = { workstationId: state.id, title: 'Injection check' };
    for (const technicianId of [{ $ne: null }, { $gt: '' }, 'not-an-id', 42, ['64b7f0c2a1b2c3d4e5f60718']]) {
      assert.equal((await call('POST', '/maintenance', { body: { ...base, technicianId } })).status, 422, JSON.stringify(technicianId));
    }
    const created = await call('POST', '/maintenance', { body: base });
    assert.equal(created.status, 201);
    assert.equal(created.json.data.technician, null);
    const attempt = await call('PATCH', `/maintenance/${created.json.data.id}`, { body: { technicianId: { $ne: null } } });
    assert.equal(attempt.status, 422);
    const cleared = await call('PATCH', `/maintenance/${created.json.data.id}`, { body: { technicianId: null } });
    assert.equal(cleared.status, 200);
    assert.equal(cleared.json.data.technician, null);
  });

  await t.test('many agents behind one address are not throttled by the per-address limit', async () => {
    const code = (await call('POST', '/enrollments', { body: { maxUses: 8, ttlHours: 1, lab: 'NAT Lab' } })).json.data.code;
    const agents = [];
    for (let i = 0; i < 8; i++) {
      const enrolled = await new Client().call('POST', '/agent/enroll', {
        body: { code, deviceUid: crypto.randomBytes(16).toString('hex'), hardware: { ...hardware, hostname: `nat-host-${i}` } }
      });
      assert.equal(enrolled.status, 201);
      agents.push(enrolled.json.data);
    }
    let limited = 0;
    await Promise.all(
      agents.map(async (agent) => {
        for (let i = 0; i < 90; i++) {
          if ((await new Client().call('GET', '/agent/config', { token: agent.token })).status === 429) limited++;
        }
      })
    );
    assert.equal(limited, 0, '720 agent requests from one address must all be accepted');
    state.extra = agents.map((agent) => agent.workstationId);
  });

  await t.test('request bodies are size-limited; agents may send larger batches', async () => {
    const big = JSON.stringify({ email: 'a@b.co', password: 'x'.repeat(300_000) });
    assert.equal((await new Client().call('POST', '/auth/login', { raw: big })).status, 413);
    const agentBig = await new Client().call('POST', '/agent/telemetry', {
      token: state.agentToken,
      raw: JSON.stringify({ samples: [], pad: 'x'.repeat(300_000) })
    });
    assert.notEqual(agentBig.status, 413);
  });

  await t.test('unknown chart ranges, including object prototype names, are refused', async () => {
    for (const range of ['constructor', '__proto__', 'toString', 'forever']) {
      assert.equal((await call('GET', `/analytics/fleet?range=${range}`)).status, 422, range);
      assert.equal((await call('GET', `/workstations/${state.id}/telemetry?range=${range}`)).status, 422, range);
    }
  });

  await t.test('unknown API paths answer 404 for everyone, so an agent never mistakes them for a revoked token', async () => {
    const anonymous = await new Client().call('GET', '/definitely-not-a-route');
    assert.equal(anonymous.status, 404);
    const agent = await new Client().call('GET', '/agent/not-a-route', { token: state.agentToken });
    assert.equal(agent.status, 404);
    const config = await new Client().call('GET', '/agent/config', { token: state.agentToken });
    assert.equal(config.status, 200);
  });

  await t.test('settings and notifications still require sign-in', async () => {
    for (const path of ['/settings', '/notifications', '/predictions']) {
      assert.equal((await new Client().call('GET', path)).status, 401, path);
    }
  });

  await t.test('API responses are not cacheable', async () => {
    const res = await fetch(`${process.env.LABTWIN_TEST_URL}/api/health`);
    assert.equal(res.headers.get('cache-control'), 'no-store');
  });

  await t.test('cleanup', async () => {
    assert.equal((await call('DELETE', `/workstations/${state.id}`)).status, 200);
    for (const id of state.extra || []) assert.equal((await call('DELETE', `/workstations/${id}`)).status, 200);
  });
});
