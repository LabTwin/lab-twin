import test from 'node:test';
import assert from 'node:assert/strict';
import { Client, skip, web, uniqueEmail, signInAdmin } from './liveClient.js';

const PASSWORD = 'correct-horse-9';

async function newUser(client = new Client()) {
  const email = uniqueEmail();
  const res = await client.call('POST', '/auth/register', { body: { name: 'Auth Tester', email, password: PASSWORD } });
  assert.equal(res.status, 201);
  return { client, email, token: res.json.data.token, user: res.json.data.user, res };
}

test('live auth: sessions, CSRF protection, logout, password change, throttling', { skip, timeout: 120000 }, async (t) => {
  await t.test('registration sets an HttpOnly, SameSite=Strict session cookie scoped to /api', async () => {
    const { res } = await newUser();
    const line = res.setCookies.find((c) => c.startsWith('labtwin_session='));
    assert.ok(line, 'session cookie is set');
    assert.match(line, /HttpOnly/i);
    assert.match(line, /SameSite=Strict/i);
    assert.match(line, /Path=\/api/i);
    assert.doesNotMatch(line, /Max-Age|Expires/i, 'a session cookie ends when the browser closes');
  });

  await t.test('weak passwords are refused with a clear reason', async () => {
    const email = uniqueEmail();
    const attempt = (password) => new Client().call('POST', '/auth/register', { body: { name: 'Weak One', email, password } });
    for (const [password, reason] of [
      ['short', /8-128/],
      ['password123', /too common/],
      ['aaaaaaaaaa', /repeated/],
      [`${email.split('@')[0]}!!`, /email address/]
    ]) {
      const res = await attempt(password);
      assert.equal(res.status, 422, password);
      assert.match(res.json.message, reason);
    }
  });

  await t.test('the cookie authenticates reads; unsafe methods also need the web-app header', async () => {
    const { client } = await newUser();
    assert.equal((await client.call('GET', '/auth/me')).status, 200);
    const blocked = await client.call('POST', '/auth/password', { body: { currentPassword: 'x', newPassword: 'y' } });
    assert.equal(blocked.status, 403);
    const allowed = await client.call('POST', '/auth/password', {
      body: { currentPassword: 'wrong-password', newPassword: 'another-pass-77' },
      headers: web
    });
    assert.equal(allowed.status, 422, 'passes the header check and fails on the wrong current password');
  });

  await t.test('a Bearer token needs no header and no cookie', async () => {
    const { token } = await newUser();
    const res = await new Client().call('GET', '/auth/me', { token });
    assert.equal(res.status, 200);
  });

  await t.test('logout clears the cookie; logout-all also kills every other token', async () => {
    const { client, token } = await newUser();
    const out = await client.call('POST', '/auth/logout', { headers: web });
    assert.equal(out.status, 200);
    assert.equal((await client.call('GET', '/auth/me')).status, 401, 'no cookie left');
    assert.equal((await new Client().call('GET', '/auth/me', { token })).status, 200, 'plain logout does not revoke a copied token');
    const all = await new Client().call('POST', '/auth/logout-all', { token });
    assert.equal(all.status, 200);
    assert.equal((await new Client().call('GET', '/auth/me', { token })).status, 401, 'logout-all revoked it');
  });

  await t.test('password change: checks, new session, old sessions revoked, old password dead', async () => {
    const { client, email, token: oldToken } = await newUser();
    const change = (body) => client.call('POST', '/auth/password', { body, headers: web });
    assert.equal((await change({ currentPassword: 'nope-nope-1', newPassword: 'brand-new-pass-5' })).status, 422);
    assert.equal((await change({ currentPassword: PASSWORD, newPassword: PASSWORD })).status, 422);
    assert.equal((await change({ currentPassword: PASSWORD, newPassword: 'password123' })).status, 422);
    const ok = await change({ currentPassword: PASSWORD, newPassword: 'brand-new-pass-5' });
    assert.equal(ok.status, 200);
    assert.ok(
      ok.setCookies.some((c) => c.startsWith('labtwin_session=')),
      'a fresh session cookie is issued'
    );
    assert.equal((await client.call('GET', '/auth/me')).status, 200, 'the changing device stays signed in');
    assert.equal((await new Client().call('GET', '/auth/me', { token: oldToken })).status, 401, 'other devices are signed out');
    assert.equal((await new Client().call('POST', '/auth/login', { body: { email, password: PASSWORD } })).status, 401);
    assert.equal((await new Client().call('POST', '/auth/login', { body: { email, password: 'brand-new-pass-5' } })).status, 200);
  });

  await t.test('repeated failures lock one account from one address, not other accounts', async () => {
    const { email } = await newUser();
    const other = await newUser();
    const attempt = () => new Client().call('POST', '/auth/login', { body: { email, password: 'wrong-wrong-1' } });
    for (let i = 0; i < 8; i++) assert.equal((await attempt()).status, 401);
    const locked = await attempt();
    assert.equal(locked.status, 429);
    assert.match(locked.json.message, /Too many failed attempts/);
    assert.equal(
      (await new Client().call('POST', '/auth/login', { body: { email, password: PASSWORD } })).status,
      429,
      'even the right password waits'
    );
    assert.equal((await new Client().call('POST', '/auth/login', { body: { email: other.email, password: PASSWORD } })).status, 200);
  });

  await t.test('deactivating or demoting a user ends their sessions immediately', async () => {
    const admin = await signInAdmin();
    const victim = await newUser();
    assert.equal((await victim.client.call('GET', '/auth/me')).status, 200);
    const off = await admin.client.call('PATCH', `/users/${victim.user.id}`, { token: admin.token, body: { active: false } });
    assert.equal(off.status, 200);
    assert.equal((await victim.client.call('GET', '/auth/me')).status, 401);
    assert.equal((await new Client().call('POST', '/auth/login', { body: { email: victim.email, password: PASSWORD } })).status, 401);
    const on = await admin.client.call('PATCH', `/users/${victim.user.id}`, { token: admin.token, body: { active: true } });
    assert.equal(on.status, 200);
    assert.equal((await new Client().call('POST', '/auth/login', { body: { email: victim.email, password: PASSWORD } })).status, 200);
  });

  await t.test('admin reset: temporary password works once, then the person must choose their own', async () => {
    const admin = await signInAdmin();
    const person = await newUser();
    const reset = await admin.client.call('POST', `/users/${person.user.id}/reset-password`, { token: admin.token });
    assert.equal(reset.status, 200);
    const temporary = reset.json.data.temporaryPassword;
    assert.match(temporary, /^[A-Za-z0-9]{5}-[A-Za-z0-9]{5}-[A-Za-z0-9]{5}$/);
    assert.equal((await person.client.call('GET', '/auth/me')).status, 401, 'old sessions end');
    assert.equal((await new Client().call('POST', '/auth/login', { body: { email: person.email, password: PASSWORD } })).status, 401);

    const fresh = new Client();
    const login = await fresh.call('POST', '/auth/login', { body: { email: person.email, password: temporary } });
    assert.equal(login.status, 200);
    assert.equal(login.json.data.user.mustChangePassword, true);
    const blocked = await fresh.call('GET', '/workstations');
    assert.equal(blocked.status, 403);
    assert.equal(blocked.json.code, 'PASSWORD_CHANGE_REQUIRED');
    assert.equal((await fresh.call('GET', '/auth/me')).status, 200);

    const changed = await fresh.call('POST', '/auth/password', {
      body: { currentPassword: temporary, newPassword: 'my-own-secret-42' },
      headers: web
    });
    assert.equal(changed.status, 200);
    assert.equal(changed.json.data.user.mustChangePassword, false);
    assert.equal((await fresh.call('GET', '/workstations')).status, 200);
  });

  await t.test('only an admin can reset, never for themselves', async () => {
    const admin = await signInAdmin();
    const viewer = await newUser();
    const target = await newUser();
    assert.equal((await viewer.client.call('POST', `/users/${target.user.id}/reset-password`, { token: viewer.token })).status, 403);
    const me = (await admin.client.call('GET', '/auth/me')).json.data;
    assert.equal((await admin.client.call('POST', `/users/${me.id}/reset-password`, { token: admin.token })).status, 422);
  });

  await t.test('the admin cannot lock themselves out', async () => {
    const admin = await signInAdmin();
    const me = (await admin.client.call('GET', '/auth/me')).json.data;
    assert.equal((await admin.client.call('PATCH', `/users/${me.id}`, { token: admin.token, body: { role: 'viewer' } })).status, 422);
    assert.equal((await admin.client.call('PATCH', `/users/${me.id}`, { token: admin.token, body: { active: false } })).status, 422);
  });
});
