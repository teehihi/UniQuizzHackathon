const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createAIProvider } = require('../services/aiProvider');

test('an expired generation deadline blocks both initial and follow-up providers', async () => {
  let calls = 0;
  const provider = createAIProvider({
    env: { AI_PROVIDER: 'meta', META_API_KEY: 'fixture', AI_FALLBACK_PROVIDER: 'gemini', GEMINI_API_KEY: 'fixture' },
    fetchImpl: async () => { calls++; }
  });
  await assert.rejects(provider.generate('quiz', 'source', { deadline: Date.now() - 1 }), err => err.status === 504);
  assert.equal(calls, 0);
});

test('a timeout is not retried on the same provider', async () => {
  let calls = 0;
  const provider = createAIProvider({
    env: { AI_PROVIDER: 'gemini', GEMINI_API_KEY: 'fixture' },
    geminiFactory: () => ({ getGenerativeModel: () => ({
      async generateContent(_, options) {
        calls++;
        assert.ok(options.timeout > 0 && options.timeout <= 2000);
        throw new DOMException('fixture', 'TimeoutError');
      }
    }) })
  });
  await assert.rejects(provider.generate('mentor', 'source', { deadline: Date.now() + 2000 }), err => err.status === 504);
  assert.equal(calls, 1);
});
