import test from 'node:test';
import assert from 'node:assert/strict';
import { objectId } from '../../backend/src/middleware/validate.js';
import { rangeSeconds } from '../../backend/src/utils/time.js';

test('objectId accepts a 24-character hex string', () => {
  assert.equal(objectId({ id: '64b7f0c2a1b2c3d4e5f60718' }, 'id'), '64b7f0c2a1b2c3d4e5f60718');
});

test('objectId treats missing, null and empty values as absent', () => {
  for (const value of [undefined, null, '']) assert.equal(objectId({ id: value }, 'id'), undefined);
  assert.throws(() => objectId({}, 'id', { required: true }), /required/);
});

test('objectId rejects operator objects, arrays, numbers and malformed strings', () => {
  for (const value of [{ $ne: null }, { $gt: '' }, ['64b7f0c2a1b2c3d4e5f60718'], 42, 'abc', '64b7f0c2a1b2c3d4e5f6071z']) {
    assert.throws(() => objectId({ id: value }, 'id'), /valid identifier/);
  }
});

test('range keys are looked up safely: object prototype names are not ranges', () => {
  assert.equal(rangeSeconds('24h'), 86400);
  for (const key of ['constructor', 'toString', '__proto__', 'hasOwnProperty', undefined, null, ['24h'], { a: 1 }]) {
    assert.equal(rangeSeconds(key), null, String(key));
  }
});
