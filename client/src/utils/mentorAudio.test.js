import test from "node:test";
import assert from "node:assert/strict";
import {mouthFromPCM, smoothMouth} from "./mentorAudio.js";

test("neutral mouth for silence and low level background", () => {
 assert.equal(mouthFromPCM(new Float32Array(512)), 0);
 assert.equal(mouthFromPCM(new Float32Array(512).fill(.005)), 0);
});
test("actual samples open mouth proportional to RMS; bounded", () => {
 assert.ok(mouthFromPCM(new Float32Array(512).fill(.13)) > .7);
 assert.equal(mouthFromPCM(new Float32Array(512).fill(.8)), 1);
 assert.equal(mouthFromPCM(new Float32Array(512).fill(-.13)), mouthFromPCM(new Float32Array(512).fill(.13)));
});
test("attack and release smooth and settle at rest", () => {
 let current = smoothMouth(0,1,.016);
 assert.ok(current > 0 && current < 1);
 for(let i=0;i<120;i++) current=smoothMouth(current,0,.016);
 assert.ok(current<.0001);
});
