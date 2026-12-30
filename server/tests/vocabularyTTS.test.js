const test = require('node:test');
const assert = require('node:assert/strict');
const azure = require('../services/azureTTSService');
const {createVocabularyTTS} = require('../services/vocabularyTTSService');
const env = {AZURE_SPEECH_KEY:'test-key',AZURE_SPEECH_REGION:'southeastasia'};
const mp3 = Buffer.from([0xff,0xfb,0,0]);
test('English pronunciation uses matching fixed voice, locale and speed, leaving Mentor unchanged', async()=>{
  for (const [accent,voice,slow] of [['en-US','en-US-JennyNeural',false],['en-GB','en-GB-SoniaNeural',true]]) {
    const audio=await azure.synthesizeSpeech('A & B < C',{env,vocabularyAccent:accent,slow,fetchImpl:async(_,opts)=>{
      assert.ok(opts.body.includes(`xml:lang="${accent}"><voice name="${voice}"><prosody rate="${slow?'-25%':'-8%'}">A &amp; B &lt; C</prosody>`));
      assert.ok(!opts.body.includes('vi-VN'));
      return new Response(mp3,{headers:{'content-type':'audio/mpeg'}});
    }});
    assert.deepEqual(audio,mp3);
  }
  await assert.rejects(azure.synthesizeSpeech('hello',{env,vocabularyAccent:'vi-VN',fetchImpl:()=>{throw Error('called')}}),/Invalid vocabulary/);
});
test('rejects malformed requests and never invokes Azure for them',async()=>{
  const tts=createVocabularyTTS({synthesize:()=>{throw Error('unexpected upstream')}});
  for (const body of [{},{text:' '},{text:'x'.repeat(161)},{text:'hello',accent:'vi-VN'},{text:'hello',slow:'false'},{text:'hello',accent:[]}]){
    await assert.rejects(tts.pronounce('u1',body),e=>e.status===400);
  }
});
test('repeated and concurrent requests reuse same per-user, accent, rate audio; failure is retryable',async()=>{
  let calls=0;let fail=false;const tts=createVocabularyTTS({synthesize:async(text,opts)=>{calls++;assert.equal(text,'Algorithm');if(fail)throw Error('provider');return mp3}});
  const data={text:' Algorithm ',accent:'en-US',slow:false};
  await Promise.all([tts.pronounce('u1',data),tts.pronounce('u1',data)]);
  await tts.pronounce('u1',data);assert.equal(calls,1);
  await tts.pronounce('u2',data);assert.equal(calls,2);
  await tts.pronounce('u1',{...data,accent:'en-GB'});assert.equal(calls,3);
  fail=true;await assert.rejects(tts.pronounce('u1',{...data,slow:true}),/provider/);
  fail=false;await tts.pronounce('u1',{...data,slow:true});assert.equal(calls,5);
});
test('limits synthesis bursts and refreshes per-account window',async()=>{
  let clock=0,calls=0;const tts=createVocabularyTTS({now:()=>clock,synthesize:async()=>{calls++;return mp3;}});
  for(let i=0;i<30;i++)await tts.pronounce('u1',{text:'word'+i});
  await assert.rejects(tts.pronounce('u1',{text:'another'}),e=>e.status===429);assert.equal(calls,30);
  await tts.pronounce('u1',{text:'word1'});assert.equal(calls,30);
  clock=61000;await tts.pronounce('u1',{text:'another'});assert.equal(calls,31);
});
