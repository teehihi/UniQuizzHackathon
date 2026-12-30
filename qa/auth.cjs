'use strict';

const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { test } = require('node:test');
const { api, account } = require('./api.cjs');

test('malformed account fields are client errors', async () => {
  await api('/auth/register', { data: { email: 'email', password: randomUUID() }, status: 400 });
  await api('/auth/login', { data: { email: 12, password: randomUUID() }, status: 400 });
});

test('case-insensitive simultaneous signup returns only one 201 and one client error', async () => {
  const data = { email: randomUUID() + '@example.test', password: randomUUID() };
  const results = await Promise.all([data.email, data.email.toUpperCase()].map(email =>
    api('/auth/register', { data: { ...data, email }, status: null })));
  assert.deepEqual(results.sort(), [201, 400]);
});

test('password change refreshes the active login and retires the previous session', async () => {
  const owner = await account();
  const data = { currentPassword: owner.data.password, newPassword: randomUUID() };
  const changed = await api('/profile/password', { token: owner.token, method: 'PUT', data });
  await api('/profile', { token: owner.token, status: 401 });
  assert.ok(changed.token);
  await api('/profile', { token: changed.token });
  await api('/auth/login', { data: owner.data, status: 401 });
  await api('/auth/login', { data: { ...owner.data, password: data.newPassword } });
});

test('a pre-upgrade login still works before the first password rotation', async () => {
  const jwt = require('node:module').createRequire(require.resolve('../server/package.json'))('jsonwebtoken');
  const { user } = await account();
  const token = jwt.sign({ userId: user.id, email: user.email }, process.env.JWT_SECRET, { expiresIn: '5m' });
  await api('/user/dashboard', { token });
  await api('/profile', { token });
});

test('new accounts reject passwords that bcrypt would silently truncate', async () => {
  await api('/auth/register', { data: { email: randomUUID() + '@example.test', password: 'ế'.repeat(25) }, status: 400 });
});
