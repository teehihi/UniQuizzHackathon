'use strict';
// Use the app's own client library against the local test server only.
const { io } = require('node:module').createRequire(require.resolve('../client/package.json'))('socket.io-client');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const assert = require('node:assert/strict');
const { test, before, after } = require('node:test');
const base = 'http://127.0.0.1:5002';
if (process.env.NODE_ENV !== 'test' || process.env.MONGO_URI !== 'mongodb://127.0.0.1:27359/uq_local_qa') {
  throw Error('Use qa/check.py');
}
let token, quizId;
const sockets = new Set();
async function api(path, data) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const res = await fetch(base + '/api' + path, { headers, method: data ? 'POST' : 'GET', body: JSON.stringify(data) });
  assert.ok(res.ok, path + ' HTTP ' + res.status);
  return res.json();
}
async function client(token = 'guest') {
  const socket = io(base, { transports: ['websocket'], auth: { token }, forceNew: true, reconnection: false });
  sockets.add(socket);
  await once(socket, 'connect', { signal: AbortSignal.timeout(5000) });
  return socket;
}
const emit = (s, event, data) => s.timeout(3500).emitWithAck(event, data);
async function ok(s, event, data) {
  const result = await emit(s, event, data);
  assert.equal(result.success, true, event + ': ' + (result.error || 'missing ack'));
  return result;
}
before(async () => {
  token = (await api('/auth/register', { email: randomUUID() + '@example.test', password: randomUUID() })).token;
  const item = { question: 'Một cộng một?', options: ['Hai', 'Ba'], answer: 'Hai' };
  quizId = (await api('/decks', { title: 'Lớp QA', questions: [item, item] }))._id;
});
after(() => { for (const s of sockets) s.disconnect(); });
async function setup({ mode = 'manual', late = true, count = 1, start = true } = {}) {
  const host = await client(token);
  const { roomCode } = await ok(host, 'create-room', { quizId, mode, settings: { allowLateJoin: late } });
  const room = { roomCode };
  const name = i => 'Khách ' + (i + 1);
  const guests = [], joined = [];
  for (let i = 0; i < count; i++) {
    guests.push(await client());
    joined.push(await ok(guests[i], 'join-room', { ...room, displayName: name(i) }));
  }
  if (start) await ok(host, 'start-game', room);
  const answer = { ...room, questionIndex: 0, answer: 'Hai', timeSpent: 2000 };
  const standings = async () => (await ok(host, 'get-leaderboard', room)).leaderboard;
  return { host, room, guest: guests[0], guests, answer, joined, standings, name };
}

test('after disconnect a returning guest keeps answers even if late join is disabled', async () => {
  const { guest, host, answer, room, standings, joined, name } = await setup({ late: false });
  const result = await ok(guest, 'submit-answer', answer);
  const update = once(host, 'participants-updated', { signal: AbortSignal.timeout(3000) });
  guest.disconnect();
  await update;
  const restored = await ok(await client(), 'join-room', {
    ...room, displayName: name(0), resumeToken: joined[0].resumeToken
  });
  assert.equal(restored.room.participants.length, 1);
  assert.equal((await standings())[0].score, result.points);
  assert.equal((await standings())[0].totalAnswers, 1);
});

test('one guest arriving cannot erase another offline player', async () => {
  const { guest, host, answer, room, standings } = await setup();
  await ok(guest, 'submit-answer', answer);
  const update = once(host, 'participants-updated', { signal: AbortSignal.timeout(3000) });
  guest.disconnect();
  await update;
  await ok(await client(), 'join-room', { ...room, displayName: 'Bạn mới' });
  assert.equal((await standings()).length, 2);
  assert.equal((await standings())[0].correctAnswers, 1);
});

test('simultaneous delivery of the same choice only counts once', async () => {
  const { guest, answer, standings } = await setup();
  const result = await Promise.all([emit(guest, 'submit-answer', answer), emit(guest, 'submit-answer', answer)]);
  assert.equal(result.filter(x => x.success).length, 1);
  const [row] = await standings();
  assert.equal(row.totalAnswers, 1);
  assert.equal(row.score, result.find(x => x.success).points);
});

test('simultaneous answers from different people both reach the host', async () => {
  const { guests, answer, standings } = await setup({ count: 3 });
  await Promise.all(guests.map(g => ok(g, 'submit-answer', answer)));
  assert.deepEqual((await standings()).map(s => s.totalAnswers), [1, 1, 1]);
});

test('a delayed answer cannot be counted after the host advances', async () => {
  const { guest, host, room, answer, standings } = await setup();
  await ok(host, 'next-question', { ...room, questionIndex: 0 });
  assert.ok((await emit(guest, 'submit-answer', answer)).error);
  assert.equal((await standings())[0].score, 0);
});

test('two next events for the same question never skip a question', async () => {
  const { host, room } = await setup();
  const step = { ...room, questionIndex: 0 };
  await ok(host, 'next-question', step);
  await emit(host, 'next-question', step);
  const current = (await ok(host, 'get-room-data', room)).room;
  assert.equal(current.currentQuestionIndex, 1);
  assert.equal(current.status, 'playing');
});

test('a completed manual game is archived and the next lobby has no stale winner', async () => {
  const { host, room, guest, answer, standings } = await setup();
  const result = await ok(guest, 'submit-answer', answer);
  await ok(host, 'next-question', { ...room, questionIndex: 0 });
  await ok(host, 'next-question', { ...room, questionIndex: 1 });
  const archived = await api('/rooms/' + room.roomCode + '/leaderboard');
  assert.equal(archived.rankings[0].score, result.points);
  await ok(host, 'restart-room', room);
  assert.deepEqual(await standings(), []);
  assert.equal((await api('/rooms/' + room.roomCode + '/leaderboard')).rankings[0].score, result.points);
});

test('a fresh lobby after explicit end does not inherit previous scores', async () => {
  const { host, room, guest, answer, standings } = await setup();
  await ok(guest, 'submit-answer', answer);
  await ok(host, 'end-game', room);
  await ok(host, 'restart-room', room);
  assert.deepEqual(await standings(), []);
});

test('the existing manual leaderboard control sends standings to the guest', async () => {
  const { host, guest, room } = await setup();
  const shown = once(guest, 'leaderboard-show', { signal: AbortSignal.timeout(5000) });
  const [ack, [event]] = await Promise.all([ok(host, 'show-leaderboard', room), shown]);
  assert.ok(ack.success);
  assert.equal(event.leaderboard.length, 1);
});
