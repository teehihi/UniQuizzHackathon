const test = require('node:test');
const assert = require('node:assert/strict');
const { createAIProvider, META_ENDPOINT, config } = require('../services/aiProvider');
const mockKey = 'mock-not-a-real-key';
const ok = content => ({
    ok: true, status: 200, json: async () => ({
        choices: [{ finish_reason: 'stop', message: { content } }]
    })
});
function provider(options = {}) {
    return createAIProvider({
        env: { AI_PROVIDER: 'meta', META_API_KEY: mockKey },
        sleep: async () => {}, ...options
    });
}

test('Meta requests use documented endpoint, bearer and cost-conscious Ember/Spark routing', async () => {
    const calls = [];
    const ai = provider({ fetchImpl: async (url, init) => {
        calls.push({ url, headers: init.headers, body: JSON.parse(init.body) });
        return ok(calls.length === 1 ? 'Chào bạn!' : '{"summary":[],"questions":[]}');
    }});
    assert.equal((await ai.generate('mentor', 'hello')).response.text(), 'Chào bạn!');
    assert.equal((await ai.generate('quiz', { contents: [{ role: 'user', parts: [{ text: 'make quiz' }] }] })).model, 'muse-spark-1.3');
    assert.equal(calls[0].url, META_ENDPOINT);
    assert.equal(calls[0].headers.Authorization, 'Bearer ' + mockKey);
    assert.equal(calls[0].body.model, 'muse-ember-1.1');
    assert.equal(calls[0].body.reasoning_effort, 'minimal');
    assert.equal(calls[0].body.store, false);
    assert.equal(calls[1].body.reasoning_effort, 'low');
    assert.equal(calls[1].body.messages[0].content, 'make quiz');
    const schema = calls[1].body.response_format.json_schema.schema;
    assert.deepEqual(schema.required, ['summary', 'questions']);
    assert.deepEqual(schema.properties.questions.items.required, ['question', 'options', 'answer', 'explanation']);
});
test('lecture, vocabulary and flashcards send their own compatible structured schema', async () => {
    const captured = [];
    const ai = provider({ fetchImpl: async (_, init) => {
        captured.push(JSON.parse(init.body));
        return ok('{}');
    }});
    for (const t of ['lecture', 'flashcards', 'word', 'words']) await ai.generate(t, 'prompt');
    assert.deepEqual(captured.map(x => x.model), ['muse-ember-1.1','muse-ember-1.1','muse-ember-1.1','muse-ember-1.1']);
    assert.deepEqual(captured.map(x => x.response_format.json_schema.schema.required),
        [['title','sections'],['flashcards'],['word','definition','example'],['words']]);
});
test('Meta quota error falls back only when explicitly configured', async () => {
    let geminiCalls = 0;
    const geminiFactory = () => ({
        getGenerativeModel: () => ({ generateContent: async () => {
            geminiCalls++;
            return { response: { text: () => 'fallback' } };
        } })
    });
    const env = { AI_PROVIDER: 'meta', META_API_KEY: mockKey, GEMINI_API_KEY: mockKey };
    let ai = provider({ env, geminiFactory, fetchImpl: async () => ({ ok:false,status:429 }) });
    await assert.rejects(ai.generate('mentor','test'), /429/);
    assert.equal(geminiCalls, 0);
    ai = provider({ env:{...env, AI_FALLBACK_PROVIDER:'gemini'}, geminiFactory, fetchImpl: async () => ({ok:false,status:429}) });
    const result = await ai.generate('mentor','test');
    assert.equal(result.provider,'gemini');
    assert.equal(result.response.text(),'fallback');
    assert.equal(geminiCalls, 1);
});
test('error bodies and credentials never included in provider exceptions', async () => {
    const ai = provider({ fetchImpl: async () => ({ok:false,status:401,text:async()=>mockKey}) });
    await assert.rejects(ai.generate('mentor','private'), e => e.message.includes('401') && !e.message.includes(mockKey));
});
test('malformed or incomplete output is rejected rather than persisted', async () => {
    let ai = provider({ fetchImpl: async () => ok('not json') });
    await assert.rejects(ai.generate('lecture','test'), /JSON/);
    ai = provider({ fetchImpl: async () => ({ok:true,json:async()=>({choices:[{finish_reason:'length',message:{content:'partial'}}]})}) });
    await assert.rejects(ai.generate('mentor','test'), /chưa hoàn chỉnh/);
});
test('metadata-only configuration does not call network and respects legacy defaults', async () => {
    assert.equal(config({ GEMINI_API_KEY: mockKey }).provider, 'gemini');
    assert.equal(config({ META_API_KEY: mockKey }).provider, 'meta');
    const ai = provider({ env:{AI_PROVIDER:'meta'}, fetchImpl: async()=>{throw new Error('unexpected network')} });
    await assert.rejects(ai.generate('mentor','test'), /Thiếu API key/);
});

test('lecture fast path preserves full input and structured schema, separate from quiz', async () => {
    const sent = [];
    const ai = provider({ fetchImpl: async (_, init) => {
        sent.push(JSON.parse(init.body));
        return ok('{"title":"Bài học","sections":[{"title":"Mục 1","content":"Nội dung"}]}');
    }});
    const document = 'Định nghĩa, công thức và ví dụ. '.repeat(500) + 'END-OF-DOCUMENT';
    await ai.generate('lecture', document);
    assert.equal(sent[0].model, 'muse-ember-1.1');
    assert.equal(sent[0].reasoning_effort, 'minimal');
    assert.equal(sent[0].max_completion_tokens, 16384);
    assert.equal(sent[0].messages[0].content, document);
    assert.deepEqual(sent[0].response_format.json_schema.schema.required, ['title','sections']);
    await ai.generate('quiz', document);
    assert.equal(sent[1].model, 'muse-spark-1.3');
    assert.equal(sent[1].reasoning_effort, 'low');
});
test('configurable lecture-only model and reasoning leave quiz and mentor unchanged', async () => {
    const sent = [];
    const ai = provider({
        env: { AI_PROVIDER:'meta', META_API_KEY:mockKey, META_MODEL:'my-ember',
            META_COMPLEX_MODEL:'my-spark', META_LECTURE_MODEL:'my-lecture',
            META_LECTURE_REASONING_EFFORT:'low' },
        fetchImpl: async (_, init) => { sent.push(JSON.parse(init.body)); return ok('{}'); }
    });
    await ai.generate('lecture','document');
    assert.equal(sent[0].model,'my-lecture');
    assert.equal(sent[0].reasoning_effort,'low');
    assert.equal(ai.modelFor('meta','mentor'),'my-ember');
    assert.equal(ai.modelFor('meta','quiz'),'my-spark');
    assert.equal(config({ AI_PROVIDER:'meta', META_LECTURE_REASONING_EFFORT:'unknown' }).lectureReasoning, 'minimal');
});
