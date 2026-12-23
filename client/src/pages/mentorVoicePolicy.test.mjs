import test from "node:test";
import assert from "node:assert/strict";
import {chooseMentorVoice, mentorVoiceOptions, vietnameseVoices} from "./mentorVoicePolicy.mjs";
const azureVoices = [{id:"vi-VN-HoaiMyNeural",label:"Hoài My"},{id:"en-US-AvaMultilingualNeural",label:"Ava"},{id:"en-US-EmmaMultilingualNeural",label:"Emma"}];
const browserVoices = [{lang:"vi-VN",name:"Linh"},{lang:"en-US",name:"English"}];
test("selects Hoai My by default, preserves a valid prior choice",()=>{
 const cap={azureVoices,vieNeuVoice:"Mai Anh",browserVoices};
 assert.equal(chooseMentorVoice({engine:"web-speech",voiceName:""},cap).voiceName,"vi-VN-HoaiMyNeural");
 assert.equal(chooseMentorVoice({engine:"azure",voiceName:"en-US-EmmaMultilingualNeural"},cap).voiceName,"en-US-EmmaMultilingualNeural");
 assert.equal(chooseMentorVoice({engine:"web-speech",voiceName:"Linh"},cap).engine,"web-speech");
});
test("when server voices unavailable, use VieNeu then installed Vietnamese; no silent legacy or Google",()=>{
 assert.equal(chooseMentorVoice({engine:"google-cloud"},{vieNeuVoice:"Mai Anh",browserVoices}).engine,"vieneu");
 assert.equal(chooseMentorVoice({engine:"azure",voiceName:"vi-VN-HoaiMyNeural"},{browserVoices}).engine,"web-speech");
 assert.equal(chooseMentorVoice({engine:"google-translate"},{}),null);
 assert.deepEqual(vietnameseVoices(browserVoices),[browserVoices[0]]);
 assert.equal(mentorVoiceOptions({}).length,0);
});
