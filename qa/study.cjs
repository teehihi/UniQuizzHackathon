'use strict';

const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { test, before } = require('node:test');
const { api, account, question } = require('./api.cjs');

let token, other, quiz, cards;
before(async () => {
  ({ token } = await account());
  other = (await account()).token;
  quiz = await api('/decks', { token, status: 201, data: {
    title: 'C++ [01] căn bản', courseCode: 'QA11', isPublic: true, questions: [question, question]
  } });
  cards = await api('/flashcards', { token, status: 201, data: {
    title: 'Từ vựng QA11', courseCode: 'QA11', flashcards: [{ front: 'Cat', back: 'Mèo' }]
  } });
});

test('owner, unrelated account and guest see the right flashcards before and after sharing', async () => {
  const route = '/flashcards/' + cards._id;
  const publicRoute = '/flashcards/public/' + cards._id;
  await api(route, { token });
  await api(publicRoute, { status: 404 });
  await api(route, { token: other, status: 404 });
  await api(route + '/public', { token, method: 'PATCH', data: { isPublic: true } });
  await api(publicRoute);
  await api(route + '/public', { token, method: 'PATCH', data: { isPublic: false } });
  await api(publicRoute, { status: 404 });
});

test('blank cards are not persisted or silently dropped', async () => {
  for (const front of ['', '   ']) {
    await api('/flashcards', { token, status: 400, data: { title: 'Nháp', flashcards: [{ front, back: 'ok' }] } });
  }
});

test('search for a course name with punctuation is literal', async () => {
  const matches = await api('/search/quizzes?q=' + encodeURIComponent('C++ [01]'));
  assert.equal(matches.count, 1);
  assert.equal(matches.data[0]._id, quiz._id);
});

test('quiz-only search keeps quiz type and returns public card metadata only', async () => {
  const result = await api('/search/quizzes?q=QA11');
  const item = result.data.find(row => row._id === quiz._id);
  assert.equal(item.type, 'quiz');
  assert.equal(item.questionCount, 2);
  assert.ok(!('questions' in item) && !('email' in item.userId));
});

test('all-search fills slots when only quizzes match and respects a global odd limit', async () => {
  for (let i = 0; i < 3; i++) {
    await api('/decks', { token, status: 201, data: { title: 'QA12 ' + i, isPublic: true, questions: [question] } });
  }
  assert.equal((await api('/search/all?q=QA12&limit=3')).data.length, 3);
  await api('/search/all?q=QA12&limit=0', { status: 400 });
  await api('/search/all?q=QA12&limit=no', { status: 400 });
});

test('a checked quiz cannot silently switch to the first answer or save duplicate choices', async () => {
  for (const bad of [{ ...question, answer: 'Năm' }, { ...question, answer: '' },
      { ...question, options: ['Hai', ' Hai '] }]) {
    const data = { title: 'Nháp', questions: [bad] };
    await api('/decks', { token, data, status: 400 });
    await api('/decks/' + quiz._id, { method: 'PUT', token, data, status: 400 });
  }
  const byLetter = { ...question, answer: 'B' };
  const saved = await api('/decks', { token, data: { title: 'Đáp án B', questions: [byLetter] }, status: 201 });
  assert.equal(saved.questions[0].answer, 'Hai');
});

test('sharing expects a boolean, malformed links return 400 rather than a DB exception', async () => {
  await api('/decks', { token, status: 400, data: { title: 'Nháp', questions: [question], isPublic: 'false' } });
  await api('/decks/public/not-an-id', { status: 400 });
  await api('/flashcards/public/not-an-id', { status: 400 });
});

test('concurrent replay saves one score, one unique quiz and one study day', async () => {
  const data = { attemptId: randomUUID(), deckId: quiz._id, answers: ['Hai', null] };
  const submissions = await Promise.all(Array.from({ length: 4 }, () => api('/user/quiz-attempts', { token: other, data })));
  assert.ok(submissions.every(r => r.score === 50));
  const report = await api('/user/dashboard', { token: other });
  assert.deepEqual([report.totalAttempts, report.completedQuizzes, report.averageScore, report.studyStreak], [1, 1, 50, 1]);
  assert.equal(report.progress.at(-1).count, 1);
  assert.equal(report.leaderboard.week.currentUser.score, 50);
  const mine = await api('/user/dashboard', { token });
  assert.equal(mine.totalAttempts, 0);
  assert.equal(mine.totalFlashcards, 1);
});
