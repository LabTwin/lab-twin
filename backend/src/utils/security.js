import crypto from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(crypto.scrypt);
const N = 16384,
  R = 8,
  P = 1,
  KEYLEN = 64;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(String(password), salt, KEYLEN, { N, r: R, p: P, maxmem: 64 * 1024 * 1024 });
  return `scrypt$${N}$${R}$${P}$${salt.toString('base64url')}$${key.toString('base64url')}`;
}

export async function verifyPassword(stored, supplied) {
  const parts = String(stored || '').split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const [, n, r, p, salt, hash] = parts;
  const expected = Buffer.from(hash, 'base64url');
  const key = await scrypt(String(supplied), Buffer.from(salt, 'base64url'), expected.length, {
    N: Number(n),
    r: Number(r),
    p: Number(p),
    maxmem: 64 * 1024 * 1024
  });
  return key.length === expected.length && crypto.timingSafeEqual(key, expected);
}

export const sha256 = (value) => crypto.createHash('sha256').update(String(value)).digest('hex');

export const newAgentToken = () => `ltd_${crypto.randomBytes(32).toString('base64url')}`;

export function newEnrollmentCode() {
  let raw = '';
  for (let i = 0; i < 10; i++) raw += CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)];
  return `${raw.slice(0, 5)}-${raw.slice(5)}`;
}

const TEMP_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';

export function newTemporaryPassword() {
  let raw = '';
  for (let i = 0; i < 15; i++) raw += TEMP_ALPHABET[crypto.randomInt(TEMP_ALPHABET.length)];
  return `${raw.slice(0, 5)}-${raw.slice(5, 10)}-${raw.slice(10)}`;
}

export const normalizeCode = (code) =>
  String(code || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
export const hashCode = (code) => sha256(normalizeCode(code));

export const newWorkstationId = () => `WS-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
