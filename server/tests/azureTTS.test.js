const test = require('node:test');
const assert = require('node:assert/strict');
const service = require('../services/azureTTSService');
const env = {AZURE_SPEECH_KEY:'test-key', AZURE_SPEECH_REGION:'southeastasia'};
const mp3 = Buffer.from([0xff,0xfb,0x00,0x00]);
test('config only uses valid operator region and key',()=>{
  assert.equal(service.getConfig({}),null);
  assert.equal(service.getConfig({...env, AZURE_SPEECH_REGION:'evil.test/path'}),null);
  assert.equal(service.getConfig(env).endpoint,'https://southeastasia.tts.speech.microsoft.com/cognitiveservices/v1');
});
test('Azure standard female voice escapes XML and returns MP3, no network',async()=>{
  const audio = await service.synthesizeSpeech('A & B < C', {env,fetchImpl:async(url,options)=>{
    assert.equal(options.headers['Ocp-Apim-Subscription-Key'],'test-key');
    assert.equal(options.redirect,'error');
    assert.match(options.body,/vi-VN-HoaiMyNeural/);
    assert.match(options.body,/A &amp; B &lt; C/);
    assert.equal(options.headers['X-Microsoft-OutputFormat'],'audio-24khz-48kbitrate-mono-mp3');
    return new Response(mp3,{headers:{'content-type':'audio/mpeg'}});
  }});
  assert.deepEqual(audio,mp3);
});
test('invalid input, non-audio and size limit rejected',async()=>{
  await assert.rejects(service.synthesizeSpeech('x'.repeat(5001),{env,fetchImpl:()=>{throw Error('called')}}),/Invalid text/);
  await assert.rejects(service.synthesizeSpeech('ok',{env,fetchImpl:async()=>new Response('error',{headers:{'content-type':'text/html'}})}),/invalid audio/);
  await assert.rejects(service.synthesizeSpeech('ok',{env,fetchImpl:async()=>new Response(mp3,{headers:{'content-type':'audio/mpeg','content-length':String(service.MAX_AUDIO_BYTES+1)}})}),/invalid audio/);
});

test('only fixed catalog voices allowed, multilingual explicitly uses vi-VN',async()=>{
  assert.equal(service.VOICES.length,3);
  await assert.rejects(service.synthesizeSpeech('ok',{env,voiceId:'arbitrary-voice',fetchImpl:()=>{throw Error('called')}}),/Voice not allowed/);
  await service.synthesizeSpeech('A & B',{env,voiceId:'en-US-AvaMultilingualNeural',fetchImpl:async(_,options)=>{
    assert.match(options.body,/xml:lang="en-US"><voice name="en-US-AvaMultilingualNeural"><lang xml:lang="vi-VN">A &amp; B<\/lang>/);
    return new Response(mp3,{headers:{'content-type':'audio/mpeg'}});
  }});
});
