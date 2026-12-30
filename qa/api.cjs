'use strict';

const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');

if (process.env.NODE_ENV !== 'test' || process.env.MONGO_URI !== 'mongodb://127.0.0.1:27359/uq_local_qa') {
  throw Error('Run via python3 -B qa/check.py only');
}
async function api(path, { token, data, method = data ? 'POST' : 'GET', status = 200 } = {}) {
  assert.ok(path.startsWith('/') && !path.startsWith('//'));
  const form = data instanceof FormData;
  const headers = form ? {} : { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const response = await fetch('http://127.0.0.1:5002/api' + path, {
    method, headers, body: form ? data : JSON.stringify(data), redirect: 'error',
    signal: AbortSignal.timeout(15000)
  });
  if (status === null) return response.status;
  assert.equal(response.status, status, method + ' ' + path + ' returned ' + response.status);
  assert.match(response.headers.get('content-type') || '', /application\/json/);
  return response.json();
}
async function account() {
  const data = { email: randomUUID() + '@example.test', password: randomUUID(), fullName: 'Bạn học' };
  const { token, user } = await api('/auth/register', { data, status: 201 });
  assert.ok(token && user.id);
  return { token, user, data };
}
const question = { question: 'Một cộng một bằng bao nhiêu?', options: ['Một', 'Hai', 'Ba', 'Bốn'], answer: 'Hai' };
module.exports = { api, account, question };
