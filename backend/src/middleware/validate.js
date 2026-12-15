import { unprocessable } from '../utils/errors.js';

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const isBlank = (value) => value === undefined || value === null || value === '';

export function str(body, key, { min = 0, max = 200, required = false, allowEmpty = false } = {}) {
  const value = body?.[key];
  if (isBlank(value)) {
    if (required) throw unprocessable(`${key} is required`);
    return allowEmpty && value === '' ? '' : undefined;
  }
  if (typeof value !== 'string') throw unprocessable(`${key} must be text`);
  const text = value.trim();
  if (text === '' && allowEmpty) return '';
  if (text.length < min || text.length > max) throw unprocessable(`${key} must be ${min}-${max} characters`);
  return text;
}

export function int(body, key, { min, max, required = false } = {}) {
  const value = body?.[key];
  if (isBlank(value)) {
    if (required) throw unprocessable(`${key} is required`);
    return undefined;
  }
  const n = Number(value);
  const outOfRange = (min !== undefined && n < min) || (max !== undefined && n > max);
  if (!Number.isInteger(n) || outOfRange) {
    const range = min !== undefined && max !== undefined ? ` between ${min} and ${max}` : '';
    throw unprocessable(`${key} must be a whole number${range}`);
  }
  return n;
}

export function date(body, key, { required = false } = {}) {
  const value = body?.[key];
  if (isBlank(value)) {
    if (required) throw unprocessable(`${key} is required`);
    return undefined;
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) throw unprocessable(`${key} must be a valid date`);
  return parsed;
}

const OBJECT_ID_RE = /^[a-f0-9]{24}$/i;

export function objectId(body, key, { required = false } = {}) {
  const value = body?.[key];
  if (isBlank(value)) {
    if (required) throw unprocessable(`${key} is required`);
    return undefined;
  }
  if (typeof value !== 'string' || !OBJECT_ID_RE.test(value)) throw unprocessable(`${key} is not a valid identifier`);
  return value;
}

export function oneOf(body, key, allowed, { required = false } = {}) {
  const value = body?.[key];
  if (isBlank(value)) {
    if (required) throw unprocessable(`${key} is required`);
    return undefined;
  }
  if (!allowed.includes(value)) throw unprocessable(`${key} must be one of: ${allowed.join(', ')}`);
  return value;
}
