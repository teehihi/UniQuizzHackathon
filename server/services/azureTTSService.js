// Azure Speech REST adapter: only the operator can configure the region and key.
const MAX_TEXT_LENGTH = 5000;
const MAX_AUDIO_BYTES = 4 * 1024 * 1024;
const VOICE = 'vi-VN-HoaiMyNeural';
const VOCABULARY_VOICES = Object.freeze({'en-US':'en-US-JennyNeural','en-GB':'en-GB-SoniaNeural'});
const MAX_VOCABULARY_TEXT = 160;
const VOICES = Object.freeze([
  { id: VOICE, label: 'Hoài My', multilingual: false },
  { id: 'en-US-AvaMultilingualNeural', label: 'Ava', multilingual: true },
  { id: 'en-US-EmmaMultilingualNeural', label: 'Emma', multilingual: true },
].map(Object.freeze));
function isVoiceAllowed(id) { return VOICES.some(voice => voice.id === id); }

function getConfig(env = process.env) {
  const key = env.AZURE_SPEECH_KEY?.trim();
  const region = env.AZURE_SPEECH_REGION?.trim().toLowerCase();
  if (!key || !region || !/^[a-z0-9]{2,32}$/.test(region)) return null;
  return { key, region, voice: VOICE, endpoint: `https://${region}.tts.speech.microsoft.com/cognitiveservices/v1` };
}

function escapeXml(value) {
  return value.replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[ch]);
}

async function synthesizeSpeech(text, { env = process.env, fetchImpl = global.fetch, voiceId = VOICE, vocabularyAccent, slow = false } = {}) {
  const config = getConfig(env);
  if (!config) throw new Error('Azure Speech not configured');
  if (typeof text !== 'string' || !text.trim() || text.length > MAX_TEXT_LENGTH) throw new Error('Invalid text');
  let voice, locale, content;
  const escaped = escapeXml(text.trim());
  if (vocabularyAccent !== undefined) {
    if (!Object.hasOwn(VOCABULARY_VOICES, vocabularyAccent) || typeof slow !== 'boolean' || text.length > MAX_VOCABULARY_TEXT) {
      throw new Error('Invalid vocabulary pronunciation settings');
    }
    voice = { id: VOCABULARY_VOICES[vocabularyAccent] };
    locale = vocabularyAccent;
    content = `<prosody rate="${slow ? '-25%' : '-8%'}">${escaped}</prosody>`;
  } else {
    voice = VOICES.find(item => item.id === voiceId);
    if (!voice) throw new Error('Voice not allowed');
    content = voice.multilingual ? `<lang xml:lang="vi-VN">${escaped}</lang>` : escaped;
    locale = voice.multilingual ? 'en-US' : 'vi-VN';
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), vocabularyAccent !== undefined ? 10000 : 30000);
  try {
    const response = await fetchImpl(config.endpoint, {
      method: 'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': config.key,
        'Content-Type': 'application/ssml+xml',
        'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
        'User-Agent': 'UniQuizz Mentor',
        Accept: 'audio/mpeg',
      },
      redirect: 'error',
      signal: controller.signal,
      body: `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="${locale}"><voice name="${voice.id}">${content}</voice></speak>`,
    });
    const mime = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!response.ok || !response.body || !['audio/mpeg', 'audio/mp3', 'application/octet-stream'].includes(mime)
        || Number(response.headers.get('content-length')) > MAX_AUDIO_BYTES) {
      await response.body?.cancel();
      throw new Error('Speech service returned invalid audio');
    }
    const reader = response.body.getReader();
    let size = 0;
    const chunks = [];
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_AUDIO_BYTES) throw new Error('Speech response too large');
        chunks.push(Buffer.from(value));
      }
    } finally {
      await reader.cancel().catch(() => {});
      reader.releaseLock();
    }
    const mp3 = Buffer.concat(chunks, size);
    if (mp3.length < 4 || !(mp3.toString('ascii', 0, 3) === 'ID3' || (mp3[0] === 0xff && (mp3[1] & 0xe0) === 0xe0))) throw new Error('Invalid MP3 audio');
    return mp3;
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { getConfig, synthesizeSpeech, escapeXml, MAX_AUDIO_BYTES, MAX_TEXT_LENGTH, VOICES, VOICE, isVoiceAllowed, VOCABULARY_VOICES, MAX_VOCABULARY_TEXT };
