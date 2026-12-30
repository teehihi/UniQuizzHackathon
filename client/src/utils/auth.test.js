import test from 'node:test';
import assert from 'node:assert/strict';
import { isTokenCurrent } from './auth.js';

test('base64url payload with Unicode and exact expiry boundary', () => {
  const encoded = Buffer.from(JSON.stringify({ note: '👉', exp: 123 })).toString('base64url');
  const sample = 'header.' + encoded + '.signature';
  assert.equal(isTokenCurrent(sample, 122999), true);
  assert.equal(isTokenCurrent(sample, 123000), false);
  for (const broken of [undefined, '', 'bad', 'a.e30.b', 'a.%.b']) {
    assert.equal(isTokenCurrent(broken, 0), false);
  }
});
