const test = require('node:test');
const assert = require('node:assert/strict');
const { createLectureAnalysis, fingerprint } = require('../services/lectureAnalysis');
const input = Buffer.from('A synthetic document with enough content to test complete extraction and generation.');
const ai = { title: 'Lesson', sections: [{ title: 'All content', content: 'Example' }] };
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

test('repeat upload reuses only this user and exact document, without re-parsing or model call', async () => {
  let extracts = 0, calls = 0;
  const db = new Map();
  const analyze = createLectureAnalysis({
    env: { AI_PROVIDER: "meta", META_API_KEY: "mock-only" },
    findPrevious: async (user, hash) => db.get(user + hash),
    extract: async input => { extracts++; await sleep(20); return { text: input.toString() }; },
    generate: async () => { calls++; await sleep(80); return ai; }
  });
  const started = performance.now();
  const first = await analyze({ userId: 'alice', input, format: 'docx' });
  const firstMs = performance.now() - started;
  db.set('alice' + first.digest, first.ai);
  const repeatStarted = performance.now();
  const repeat = await analyze({ userId: 'alice', input, format: 'docx' });
  const repeatMs = performance.now() - repeatStarted;
  assert.equal(first.cacheHit, false);
  assert.equal(repeat.cacheHit, true);
  assert.deepEqual(repeat.ai, ai);
  assert.equal(calls, 1);
  assert.equal(extracts, 1);
  console.log('Mock cold vs repeat ms:', { cold: firstMs.toFixed(1), repeat: repeatMs.toFixed(1) });
  await analyze({ userId: 'bob', input, format: 'docx' });
  assert.equal(calls, 2);
});
test('concurrent exact uploads share one extraction and generation', async () => {
  let calls = 0;
  const analyze = createLectureAnalysis({
    env: { AI_PROVIDER: "meta", META_API_KEY: "mock-only" },
    findPrevious: async () => null,
    extract: async input => ({ text: input.toString() }),
    generate: async () => { calls++; await sleep(20); return ai; }
  });
  const result = await Promise.all(Array.from({ length: 3 }, () => analyze({ userId: 'a', input, format: 'pdf' })));
  assert.equal(calls, 1);
  assert.equal(result.filter(a => a.cacheHit).length, 2);
});
test('different bytes, formats and model configuration invalidate the fingerprint', () => {
  assert.notEqual(fingerprint(input, 'pdf', {}), fingerprint(Buffer.concat([input, Buffer.from('x')]), 'pdf', {}));
  assert.notEqual(fingerprint(input, 'pdf', {}), fingerprint(input, 'docx', {}));
  assert.notEqual(fingerprint(input, 'pdf', { AI_PROVIDER: 'meta', META_COMPLEX_MODEL: 'muse-spark' }), fingerprint(input, 'pdf', {}));
});
test('URL requests never reuse stale contents and failed generation is retryable', async () => {
  let attempts = 0;
  const analyze = createLectureAnalysis({
    env: { AI_PROVIDER: "meta", META_API_KEY: "mock-only" },
    findPrevious: async () => { throw new Error('URLs must not query cache'); },
    extract: async () => ({ text: input.toString() }),
    generate: async () => { if (++attempts === 1) throw new Error('provider timeout'); return ai; }
  });
  const args = { userId: 'a', input: 'https://example.invalid', format: 'url', reuse: false };
  await assert.rejects(analyze(args), /provider timeout/);
  const result = await analyze(args);
  assert.equal(result.cacheHit, false); assert.equal(result.digest, null);
  assert.equal(result.extractedLength, input.length);
});
test('failed cached generation not retained in memory', async () => {
  let attempts = 0;
  const analyze = createLectureAnalysis({
    env: { AI_PROVIDER: "meta", META_API_KEY: "mock-only" },
    findPrevious: async () => null,
    extract: async () => ({ text: input.toString() }),
    generate: async () => { if (++attempts === 1) throw new Error('provider timeout'); return ai; }
  });
  const args = { userId: 'a', input, format: 'pdf' };
  await assert.rejects(analyze(args), /provider timeout/);
  assert.deepEqual((await analyze(args)).ai, ai);
});

test('lecture cache key matches actual dedicated model and reasoning, not quiz model', () => {
    const env = { AI_PROVIDER:'meta', META_API_KEY:'mock-only' };
    assert.equal(fingerprint(input,'pdf',env),fingerprint(input,'pdf',{...env,META_COMPLEX_MODEL:'different-quiz'}));
    assert.notEqual(fingerprint(input,'pdf',env),fingerprint(input,'pdf',{...env,META_LECTURE_MODEL:'different-lecture'}));
    assert.notEqual(fingerprint(input,'pdf',env),fingerprint(input,'pdf',{...env,META_LECTURE_REASONING_EFFORT:'low'}));
});
