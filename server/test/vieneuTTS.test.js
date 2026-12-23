const test = require('node:test');
const assert = require('node:assert/strict');
const service = require('../services/vieneuTTSService');

const env = { TTS_PROVIDER: 'vieneu', VIENEU_TTS_BASE_URL: 'http://127.0.0.1:8000/v1' };
const wave = Buffer.alloc(44);
wave.write('RIFF', 0);
wave.write('WAVE', 8);

test('requires explicit provider and valid configured URL', () => {
  assert.equal(service.getConfig({}), null);
  assert.equal(service.getConfig({ ...env, TTS_PROVIDER: 'google' }), null);
  assert.equal(service.getConfig({ ...env, VIENEU_TTS_BASE_URL: 'file:///v1' }), null);
  assert.equal(service.getConfig({ ...env, VIENEU_TTS_BASE_URL: 'https://u:p@example.test/v1' }), null);
  assert.equal(service.getConfig({ ...env, VIENEU_TTS_BASE_URL: 'https://example.test/v1?token=123' }), null);
  assert.equal(service.getConfig(env).endpoint, 'http://127.0.0.1:8000/v1/audio/speech');
});

test('synthesis uses configured female preset and returns a WAV without external requests', async () => {
  const audio = await service.synthesizeSpeech('Xin chào!', {
    env: { ...env, VIENEU_TTS_API_KEY: 'test-placeholder' },
    fetchImpl: async (url, options) => {
      assert.equal(url, 'http://127.0.0.1:8000/v1/audio/speech');
      assert.equal(options.redirect, 'error');
      assert.equal(options.headers.Authorization, 'Bearer test-placeholder');
      assert.deepEqual(JSON.parse(options.body), {
        input: 'Xin chào!', model: 'vieneu-v3-turbo', voice: 'Mai Anh', response_format: 'wav',
      });
      return new Response(wave, { headers: { 'Content-Type': 'audio/wav' } });
    },
  });
  assert.deepEqual(audio, wave);
});

test('rejects bad or oversized audio, including unannounced chunked output', async () => {
  await assert.rejects(service.readWaveResponse(new Response('not audio', { headers: { 'Content-Type': 'text/html' } })), /content type/);
  await assert.rejects(service.readWaveResponse(new Response(wave, { headers: { 'Content-Type': 'audio/wav', 'Content-Length': '99999' } }), 44), /size/);
  await assert.rejects(service.readWaveResponse(new Response(wave, { headers: { 'Content-Type': 'audio/wav' } }), 43), /too large/);
  await assert.rejects(service.readWaveResponse(new Response(Buffer.alloc(44), { headers: { 'Content-Type': 'audio/wav' } })), /Invalid WAV/);
});

test('invalid input does not contact the upstream and failures release the admission lock', async () => {
  const fetchImpl = async () => { throw new Error('upstream failure'); };
  await assert.rejects(service.synthesizeSpeech('x'.repeat(5001), { env, fetchImpl }), /Invalid text/);
  await assert.rejects(service.synthesizeSpeech('a', { env, fetchImpl }), /upstream failure/);
  await assert.rejects(service.synthesizeSpeech('b', { env, fetchImpl }), /upstream failure/);
});

test('aborts a stalled request and releases the lock', async () => {
  await assert.rejects(service.synthesizeSpeech('Xin chào', {
    env: { ...env, VIENEU_TTS_TIMEOUT_MS: '1000' },
    fetchImpl: async (_url, { signal }) => new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(new Error('timeout')), { once: true });
    }),
  }), /timeout/);
  const result = await service.synthesizeSpeech('Xin chào', {
    env,
    fetchImpl: async () => new Response(wave, { headers: { 'Content-Type': 'audio/wav' } }),
  });
  assert.equal(result.length, 44);
});
