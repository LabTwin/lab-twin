import crypto from 'node:crypto';

export const BASE = process.env.LABTWIN_TEST_URL;
export const skip = BASE ? false : 'set LABTWIN_TEST_URL (and admin credentials) to run against a live server';
export const ADMIN = { email: process.env.LABTWIN_TEST_ADMIN_EMAIL, password: process.env.LABTWIN_TEST_ADMIN_PASSWORD };

export class Client {
  constructor() {
    this.cookies = new Map();
  }

  async call(method, path, { token, body, headers = {}, raw } = {}) {
    const cookie = [...this.cookies].map(([name, value]) => `${name}=${value}`).join('; ');
    const res = await fetch(`${BASE}/api${path}`, {
      method,
      headers: {
        ...(raw === undefined ? { 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
        ...headers
      },
      body: raw !== undefined ? raw : body === undefined ? undefined : JSON.stringify(body)
    });
    const setCookies = res.headers.getSetCookie();
    for (const line of setCookies) {
      const [pair] = line.split(';');
      const at = pair.indexOf('=');
      const name = pair.slice(0, at).trim();
      const value = pair.slice(at + 1).trim();
      if (/expires=Thu, 01 Jan 1970/i.test(line) || value === '') this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
    const json = await res.json().catch(() => ({}));
    return { status: res.status, json, setCookies };
  }
}

export const web = { 'X-LabTwin-Client': 'web' };
export const uniqueEmail = (prefix = 'it') => `${prefix}-${crypto.randomUUID()}@example.test`;

export async function signInAdmin() {
  const client = new Client();
  const res = await client.call('POST', '/auth/login', { body: ADMIN });
  if (res.status !== 200) throw new Error(`admin sign-in failed (${res.status}): ${JSON.stringify(res.json)}`);
  return { client, token: res.json.data.token };
}
