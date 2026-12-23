import test from "node:test";
import assert from "node:assert/strict";
import {sampleHinaMotion, blinkWeight} from "./hinaMotion.js";

test("idle pose changes naturally and remains within gentle rotation limits", () => {
  assert.notDeepEqual(sampleHinaMotion(0), sampleHinaMotion(2));
  for(let t=0;t<90;t+=.05) {
    const m=sampleHinaMotion(t,.7);
    assert.ok(m.head.every(r => Math.abs(r)<10));
    assert.ok(m.spine.every(r => Math.abs(r)<3));
    assert.ok(m.ear >= -1 && m.ear <= 6);
    assert.ok(m.smile>=0 && m.smile<=.3);
  }
});
test("reduced motion leaves bind pose and disables cosmetic expressions",()=>{
  const m=sampleHinaMotion(38,1,true);
  for (const value of Object.values(m)) assert.ok(Array.isArray(value)?value.every(x=>x===0):value===0);
});
test("a blink closes fully then returns to neutral",()=>{
  assert.equal(blinkWeight(0,1),0);
  assert.equal(blinkWeight(1.075,1),1);
  assert.ok(blinkWeight(1.17,1)>0 && blinkWeight(1.17,1)<1);
  assert.equal(blinkWeight(1.24,1),0);
});
