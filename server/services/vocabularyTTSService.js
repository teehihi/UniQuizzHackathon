const crypto = require('node:crypto');
const azure = require('./azureTTSService');

// Vocabulary audio is short, but bound synthesis cost and memory even under
// rapid repeated taps. Entries are scoped to the authenticated account.
function createVocabularyTTS({ synthesize = azure.synthesizeSpeech, now = Date.now } = {}) {
  const cache = new Map();
  const inflight = new Map();
  const budgets = new Map();
  const MAX_CACHE = 64;
  const MAX_ENTRY_BYTES = 128 * 1024;
  const MAX_INFLIGHT = 6;
  const MAX_RATE_ACCOUNTS = 512;
  const TTL = 30 * 60 * 1000;

  function fail(status, message) {
    return Object.assign(new Error(message), {status});
  }
  async function pronounce(userId, data = {}) {
    const {text, accent = 'en-US', slow = false} = data || {};
    if (typeof text !== 'string' || !text.trim() || text.length > azure.MAX_VOCABULARY_TEXT ||
        typeof accent !== 'string' || !Object.hasOwn(azure.VOCABULARY_VOICES, accent) || typeof slow !== 'boolean') {
      throw fail(400, 'Từ vựng hoặc tùy chọn phát âm không hợp lệ.');
    }
    const phrase = text.trim();
    const timestamp = now();
    const key = crypto.createHash('sha256').update(JSON.stringify([userId, accent, slow, phrase])).digest('hex');
    const hit = cache.get(key);
    if (hit && hit.expiresAt > timestamp) return hit.audio;
    if (hit) cache.delete(key);
    if (inflight.has(key)) return inflight.get(key);
    if (inflight.size >= MAX_INFLIGHT) throw fail(429, 'Giọng đọc đang bận. Vui lòng thử lại.');
    for (const [id, value] of budgets) {
      if (value.expiresAt <= timestamp) budgets.delete(id);
    }
    let budget = budgets.get(userId);
    if (!budget) {
      if (budgets.size >= MAX_RATE_ACCOUNTS) throw fail(429, 'Giọng đọc đang bận. Vui lòng thử lại.');
      budget = {count:0, expiresAt:timestamp + 60000};
      budgets.set(userId, budget);
    }
    if (budget.count >= 30) throw fail(429, 'Bạn đã đọc nhiều từ liên tiếp. Hãy thử lại sau một phút.');
    budget.count++;
    const pending = Promise.resolve().then(() => synthesize(phrase, { vocabularyAccent: accent, slow }))
      .then(audio => {
        if (audio.length <= MAX_ENTRY_BYTES) {
          if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value);
          cache.set(key, {audio,expiresAt:now()+TTL});
        }
        return audio;
      }).finally(() => inflight.delete(key));
    inflight.set(key,pending);
    return pending;
  }
  return {pronounce};
}

module.exports = { createVocabularyTTS, ...createVocabularyTTS() };
