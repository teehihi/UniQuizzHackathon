const { createHash } = require('node:crypto');
const { config } = require('./aiProvider');

// Increment when extraction or lecture-generation instructions change.
const ANALYSIS_VERSION = 'lecture-v3-hina';
function fingerprint(input, format, env = process.env) {
  const cfg = config(env);
  const profile = [
    ANALYSIS_VERSION,
    format,
    cfg.provider,
    cfg.provider === 'meta' ? cfg.models.metaLecture : cfg.models.gemini,
    cfg.provider === 'meta' ? cfg.lectureReasoning : ''
  ];
  return createHash('sha256').update(JSON.stringify(profile)).update('\0').update(input).digest('hex');
}

function copyAnalysis(value) {
  return {
    title: value.title,
    sections: value.sections.map(({ title, content }) => ({ title, content }))
  };
}

// Per-user deduplication; never reuse private material across users.
// Re-uploads still create a separate lecture record so history and file metadata
// behave as before. Only parsing and generation are reused.
function createLectureAnalysis({ findPrevious, extract, generate, env = process.env }) {
  const inFlight = new Map();
  return async function analyze({ userId, input, format, reuse = true, digestInput = input }) {
    // If fallback is enabled, the actual generation provider can vary. Do not
    // persist/reuse this analysis under the preferred provider's fingerprint.
    const cfg = config(env);
    const digest = reuse && !cfg.fallback && cfg.keys[cfg.provider] ? fingerprint(digestInput, format, env) : null;
    const key = digest && JSON.stringify([String(userId), digest]);
    if (key && inFlight.has(key)) {
      const result = await inFlight.get(key);
      return { ...result, ai: copyAnalysis(result.ai), cacheHit: true };
    }
    const job = (async () => {
      const started = Date.now();
      if (digest) {
        const previous = await findPrevious(userId, digest);
        if (previous) return {
          ai: copyAnalysis(previous), digest, cacheHit: true,
          timing: { cacheMs: Date.now() - started }
        };
      }
      const parseStart = Date.now();
      const extracted = await extract(input, format);
      const text = extracted.text;
      const parseMs = Date.now() - parseStart;
      if (!text || text.trim().length < 50) {
        const error = new Error('Nội dung quá ngắn');
        error.statusCode = 400;
        throw error;
      }
      const generationStart = Date.now();
      const ai = await generate(text);
      return {
        ai: copyAnalysis(ai), digest, cacheHit: false, extractedLength: text.length,
        timing: { parseMs, generationMs: Date.now() - generationStart }
      };
    })();
    if (key) inFlight.set(key, job);
    try {
      return await job;
    } finally {
      if (key && inFlight.get(key) === job) inFlight.delete(key);
    }
  };
}
module.exports = { createLectureAnalysis, fingerprint };
