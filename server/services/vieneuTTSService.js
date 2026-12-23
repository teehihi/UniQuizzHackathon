// Optional self-hosted Vietnamese TTS (VieNeu OpenAI-compatible endpoint).
// All endpoint, model, voice and credentials are controlled by the server.
const MAX_TEXT_LENGTH = 5000;
const MAX_AUDIO_BYTES = 24 * 1024 * 1024;
let busy = false;

function getConfig(env = process.env) {
  if (env.TTS_PROVIDER !== 'vieneu' || !env.VIENEU_TTS_BASE_URL) return null;
  try {
    const url = new URL(env.VIENEU_TTS_BASE_URL);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) return null;
    const basePath = url.pathname.replace(/\/+$/, '');
    if (basePath !== '/v1') return null;
    // HTTP permits local/private deployments; operators should use HTTPS for remote hosts.
    url.pathname = basePath + '/audio/speech';
    const timeout = Number(env.VIENEU_TTS_TIMEOUT_MS || 90000);
    return {
      endpoint: url.toString(),
      model: env.VIENEU_TTS_MODEL || 'vieneu-v3-turbo',
      voice: env.VIENEU_TTS_VOICE || 'Mai Anh',
      apiKey: env.VIENEU_TTS_API_KEY || '',
      timeout: Number.isFinite(timeout) ? Math.max(1000, Math.min(120000, timeout)) : 90000,
    };
  } catch {
    return null;
  }
}

function isAvailable() {
  return getConfig() !== null;
}

async function readWaveResponse(response, maxBytes = MAX_AUDIO_BYTES) {
  const mime = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  if (!['audio/wav', 'audio/x-wav', 'audio/wave', 'audio/vnd.wave', 'application/octet-stream'].includes(mime)) {
    await response.body?.cancel();
    throw new Error('Invalid audio content type');
  }
  if (!response.body || Number(response.headers.get('content-length')) > maxBytes) {
    await response.body?.cancel();
    throw new Error('Invalid audio response size');
  }
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) throw new Error('Audio response too large');
      chunks.push(Buffer.from(value));
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
  const wav = Buffer.concat(chunks, size);
  if (wav.length < 44 || wav.toString('ascii', 0, 4) !== 'RIFF' || wav.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error('Invalid WAV audio');
  }
  return wav;
}

// Inject dependencies only from trusted callers/tests, never from an HTTP body.
async function synthesizeSpeech(text, { fetchImpl = global.fetch, env = process.env } = {}) {
  const config = getConfig(env);
  if (!config) throw new Error('VieNeu TTS not configured');
  if (typeof text !== 'string' || !text.trim() || text.length > MAX_TEXT_LENGTH) {
    throw new Error('Invalid text length');
  }
  if (busy) throw new Error('VieNeu TTS busy');
  busy = true;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeout);
  try {
    const response = await fetchImpl(config.endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'audio/wav',
        ...(config.apiKey ? { Authorization: 'Bearer ' + config.apiKey } : {}),
      },
      body: JSON.stringify({
        model: config.model,
        voice: config.voice,
        input: text.trim(),
        response_format: 'wav',
      }),
      redirect: 'error',
      signal: controller.signal,
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error('VieNeu synthesis unavailable');
    }
    return await readWaveResponse(response);
  } finally {
    clearTimeout(timer);
    busy = false;
  }
}

module.exports = { getConfig, isAvailable, synthesizeSpeech, readWaveResponse, MAX_TEXT_LENGTH, MAX_AUDIO_BYTES };
