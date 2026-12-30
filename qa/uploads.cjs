'use strict';
const { test, before } = require('node:test');
const assert = require('node:assert/strict');
const { api, account } = require('./api.cjs');
const { file, types, article, video, text, question } = require('./sources.cjs');
let token;
before(async () => { ({ token } = await account()); });
const form = async (ext, buf, type = types[ext], filename = 'demo.' + ext) => {
  const data = new FormData();
  data.set('title', 'Quang hợp');
  data.set('questionCount', '1');
  data.set('count', '8');
  data.set('file', new Blob([buf || await file(ext)], { type }), filename);
  return data;
};
const quiz = changes => ({ title: 'Quang hợp', text, questionCount: 1, preview: true, ...changes });
const preview = (data, status = 200) => api('/upload?preview=true', { token, data, status });

for (const ext of ['pdf', 'docx', 'pptx', 'txt']) {
  test('extract and generate a quiz from ' + ext.toUpperCase(), async () => {
    const result = await api('/extract-content', { token, data: await form(ext) });
    assert.equal(result.metadata.format, ext === 'txt' ? 'text' : ext);
    assert.match(result.content, ext === 'pdf' ? /photosynthesis/ : /Quang hợp/);
    assert.equal((await preview(await form(ext))).questions[0].answer, question.answer);
    if (ext === 'pdf') assert.equal(result.metadata.pages, 1);
  });
}

test('quiz via text, web and video metadata, no persisted preview deck', async () => {
  for (const data of [{ text }, { url: article }, { url: video }]) {
    const out = await preview({ ...data, title: 'Tri thức', questionCount: 1 });
    assert.equal(out.questions[0].answer, question.answer);
    assert.equal(out.preview, true);
  }
  assert.equal((await api('/decks', { token })).length, 0);
});

test('YouTube result describes its source, not a transcript', async () => {
  const out = await api('/extract-content', { token, data: { url: video } });
  assert.equal(out.metadata.source, 'title-description');
  assert.equal(out.metadata.videoId, 'UQTEST12345');
});

test('reject ambiguous inputs, invalid question counts and overlong text before generation', async () => {
  for (const bad of [{ url: article }, { text: 12 }, { title: '  ' }, { questionCount: 21 },
    { questionCount: '2a' }, { questionCount: -1 }, { text: 'Q'.repeat(100001) }]) {
    await preview(quiz(bad), 400);
  }
});

test('unsupported format and inconsistent file type produce actionable JSON', async () => {
  for (const data of [await form('txt', undefined, 'application/octet-stream', 'note.xyz'),
    await form('pdf', await file('docx')), await form('pptx', Buffer.from('no slides')),
    await form('txt', Buffer.from([255, 254, 0, 88]))]) {
    await preview(data, 400);
  }
});

test('the 10 MiB upload limit returns JSON 413', async () => {
  await preview(await form('txt', Buffer.alloc(10 * 1024 * 1024 + 1, 97)), 413);
});

test('mentor lecture upload, reopening history and chat response text', async () => {
  const lecture = await api('/mentor/upload', { token, data: await form('pptx'), status: 201 });
  assert.equal(lecture.sections[0].title, 'Quang hợp');
  const previous = await api('/mentor/lectures/' + lecture._id, { token });
  assert.equal(previous.title, lecture.title);
  const reply = await api('/mentor/chat', { token, data: { question: 'Diệp lục có tác dụng gì?', lectureContext: text } });
  assert.equal(typeof reply.response, 'string');
  assert.match(reply.response, /Diệp lục/);
});

test('empty lecture question cannot reach the model', async () => {
  await api('/mentor/chat', { token, data: { question: '   ' }, status: 400 });
});

test('a word can be added without an optional example', async () => {
  const topic = await api('/topics/generate', { token, data: { title: 'Nature' }, status: 201 });
  const result = await api('/topics/' + topic._id + '/words', { token, data: { word: 'leaf', definition: 'lá cây' } });
  assert.equal(result.words.at(-1).word, 'leaf');
  await api('/topics/' + topic._id + '/words', { token, data: { word: '  ', definition: 'lá cây' }, status: 400 });
});

test('generated flashcards can use PPTX, empty AI set rejected before save', async () => {
  const set = await api('/flashcards/generate', { token, data: await form('pptx'), status: 201 });
  assert.equal(set.flashcards.length, 8);
  await api('/flashcards/generate', { token, data: { text: 'UQEMPTY ' + text, title: 'Empty' }, status: 502 });
  assert.equal((await api('/flashcards', { token })).length, 1);
});

for (const [code, status] of [['UQBUSY', 503], ['UQSLOW', 504], ['UQBADJSON', 502], ['UQEMPTY', 502], ['UQANSWER', 502]]) {
  test('safe AI error and no new RAG document on ' + code, async () => {
    const start = Date.now();
    const out = await preview(quiz({ text: code + ' ' + text, storeDocument: true }), status);
    assert.ok(Date.now() - start < 6000, 'timeout was not bounded with the 1s fixture budget');
    assert.ok(out.message && !/fixture body|API key|meta AI|UQ[A-Z]+/.test(out.message));
    const list = await api('/rag/documents', { token });
    assert.equal(list.documents.length, 0, 'failed generations left documents behind');
  });
}
