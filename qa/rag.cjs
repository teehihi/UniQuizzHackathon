'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { api, account } = require('./api.cjs');
const { text } = require('./sources.cjs');

async function store(token, title = 'Quang hợp', body = text) {
  const data = { title, text: body, questionCount: 1, preview: true, storeDocument: true };
  const saved = await api('/upload', { token, data });
  assert.ok(saved.storedDocument?.id, 'Source was not stored');
  return saved.storedDocument.id;
}
async function search(token, q = 'Quang', filters = '') {
  return api('/rag/search?q=' + encodeURIComponent(q) + filters, { token });
}
const update = (token, id, data, status = 200) => api('/rag/documents/' + id, { token, data, method: 'PUT', status });
const remove = (token, id) => api('/rag/documents/' + id, { token, method: 'DELETE' });
const context = (token, data = {}) => api('/rag/context', { token, data: { query: 'Quang', ...data } });

test('search on an empty library is successful, with useful pagination', async () => {
  const { token } = await account();
  const out = await search(token);
  assert.deepEqual(out.documents, []);
  assert.equal(out.pagination.totalItems, 0);
});

test('a real source can be found, renamed then deleted without waiting for cache expiry', async () => {
  const { token } = await account();
  const id = await store(token);
  const result = await search(token);
  assert.equal(result.documents.length, 1);
  assert.equal(result.documents[0]._id, id);
  await update(token, id, { title: 'Thực vật' });
  assert.equal((await search(token)).documents[0].title, 'Thực vật');
  await remove(token, id);
  assert.deepEqual((await search(token)).documents.map(d => d._id), []);
});

test('unsharing a document takes effect for a previous public reader, including context', async () => {
  const { token } = await account();
  const { token: reader } = await account();
  const id = await store(token);
  await update(token, id, { isPublic: true });
  const read = () => search(reader, 'Quang', '&includePublic=true');
  assert.equal((await read()).documents[0]._id, id);
  assert.ok((await context(reader, { includePublic: true })).sources.length);
  await update(token, id, { isPublic: false });
  assert.equal((await read()).documents.length, 0);
  assert.equal((await context(reader, { includePublic: true })).sources.length, 0);
});

test('invalid sharing values do not change document visibility', async () => {
  const { token } = await account();
  const id = await store(token);
  await update(token, id, { isPublic: 'false' }, 400);
  await api('/rag/context', { token, data: { query: 'quang', includePublic: 'false' }, status: 400 });
});

test('a long chunk still provides a bounded excerpt that contains the query', async () => {
  const { token } = await account();
  await store(token, 'Sinh học', 'Thực vật có hoa và lá. '.repeat(85) + text);
  const result = await context(token, { maxContextLength: 300, maxChunks: 1 });
  assert.match(result.context, /Quang/i);
  assert.ok(result.context.length <= 300);
  assert.equal(result.totalChunks, 1);
  assert.equal(result.sources[0].title, 'Sinh học');
  assert.ok(result.relevantChunks[0].content.length <= 300);
});

test('ordinary RAG chat and generation use material from this user', async () => {
  const { token } = await account();
  await store(token);
  const response = await api('/mentor/chat-rag', { token, data: { question: 'Quang hợp', useRAG: true } });
  assert.ok(response.answer);
  assert.equal(response.ragMetadata?.sourcesUsed, 1);
  const quiz = await api('/upload', { token, data: { title: 'Ôn tập', questionCount: 1, useRAG: true, text, preview: true } });
  assert.equal(quiz.ragMetadata?.sourcesUsed, 1);
  const docs = await api('/rag/documents', { token });
  assert.equal(docs.documents[0].usageStats.mentorQuestions, 1);
  assert.equal(docs.documents[0].usageStats.quizGenerated, 1);
});

test('library search works on a fresh DB without a separate text-index maintenance script', async () => {
  const { token } = await account();
  await store(token);
  const docs = await api('/rag/documents?search=quang', { token });
  assert.equal(docs.documents.length, 1);
});

test('third search page and total agree with the number of matches', async () => {
  const { token } = await account();
  for (let i = 0; i < 5; ++i) await store(token, 'Quang hợp ' + i);
  const ids = new Set();
  for (const page of [1, 2, 3]) {
    const result = await search(token, 'Quang', '&page=' + page + '&limit=2');
    assert.equal(result.pagination.totalItems, 5);
    assert.equal(result.pagination.itemsOnPage, page === 3 ? 1 : 2);
    result.documents.forEach(d => ids.add(d._id));
  }
  assert.equal(ids.size, 5);
  const past = await search(token, 'Quang', '&page=5&limit=2');
  assert.equal(past.pagination.itemsOnPage, 0);
});

test('advanced search respects both cached options and current ownership', async () => {
  const { token } = await account();
  const id = await store(token);
  const query = () => api('/rag/search/advanced', { token, data: { query: 'Quang', limit: 5 } });
  const result = await query();
  assert.equal(result.documents.items[0]._id, id);
  await remove(token, id);
  assert.equal((await query()).documents.items.length, 0);
});

test('failed uploads do not deplete library space', async () => {
  const { token } = await account();
  const data = { title: 'Không lưu', text: 'UQBUSY ' + text, questionCount: 1, preview: true, storeDocument: true };
  const status = await api('/upload', { token, data, status: null });
  assert.ok(status >= 500);
  assert.equal((await api('/rag/documents', { token })).documents.length, 0);
});
