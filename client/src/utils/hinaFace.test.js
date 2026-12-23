import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {HINA_FACE_TARGETS,newHinaFace,sampleHinaFace,smoothHinaFace,hinaFaceWeights} from "./hinaFace.js";

test("every expression uses a genuine bundled GLB morph target",()=>{
  const raw=readFileSync(new URL("../../public/mentor/hina.glb",import.meta.url));
  const gltf=JSON.parse(raw.subarray(20,20+raw.readUInt32LE(12)).toString("utf8"));
  const names=new Set(gltf.meshes.flatMap(m=>m.extras?.targetNames||[]));
  for(const target of Object.values(HINA_FACE_TARGETS)) assert.ok(names.has(target),target);
  assert.ok(names.has("Fcl_MTH_A"));
});
test("greeting visibly smiles; attentive/curious and thinking expressions differ",()=>{
  const greeting=sampleHinaFace(2),rest=sampleHinaFace(4),curious=sampleHinaFace(4.7),thinking=sampleHinaFace(7,0,1);
  assert.ok(greeting.joy>=.7 && greeting.eyesJoy>.45);
  assert.ok(rest.joy<.1 && rest.fun<.25);
  assert.ok(curious.browJoy>rest.browJoy);
  assert.ok(thinking.browSorrow>.2 && thinking.fun<.1);
});
test("no competing full weight against real speech or blink",()=>{
  const face=sampleHinaFace(2);
  for(let a=0;a<=1;a+=.05){
    const w=hinaFaceWeights(face,a,.8);
    assert.ok(w.fun+w.joy+a<=1.00001);
    assert.ok(w.eyesJoy<=.2);
  }
  const full=hinaFaceWeights(face,1,1);
  assert.equal(full.fun,0);assert.equal(full.joy,0);assert.equal(full.eyesJoy,0);
});
test("smoothing approaches target without hard snaps; reduced motion stays relaxed",()=>{
  const start=newHinaFace(),target=sampleHinaFace(2);
  const next=smoothHinaFace(start,target,.016);
  assert.ok(next.joy>0 && next.joy<target.joy);
  assert.deepEqual(sampleHinaFace(2,1,1,true),sampleHinaFace(8,0,0,true));
});
