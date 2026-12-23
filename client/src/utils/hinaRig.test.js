import {readFileSync} from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import {createHinaRigController,sampleHinaArms} from "./hinaRig.js";

function loadSkeleton(){
  const raw=readFileSync(new URL("../../public/mentor/hina.glb",import.meta.url));
  const gltf=JSON.parse(raw.subarray(20,20+raw.readUInt32LE(12)).toString("utf8"));
  const joints=new Set(gltf.skins.flatMap(s=>s.joints));
  const nodes=gltf.nodes.map((n,i)=>{
    const obj=joints.has(i)?new THREE.Bone():new THREE.Object3D();
    obj.name=n.name||"node"+i;
    if(n.matrix)new THREE.Matrix4().fromArray(n.matrix).decompose(obj.position,obj.quaternion,obj.scale);
    else{
      if(n.translation)obj.position.fromArray(n.translation);
      if(n.rotation)obj.quaternion.fromArray(n.rotation);
      if(n.scale)obj.scale.fromArray(n.scale);
    }
    return obj;
  });
  gltf.nodes.forEach((n,i)=>(n.children||[]).forEach(c=>nodes[i].add(nodes[c])));
  const root=new THREE.Group();for(const i of gltf.scenes[gltf.scene||0].nodes)root.add(nodes[i]);
  return {root,nodes};
}
const pos=(nodes,name)=>nodes.find(n=>n.name===name).getWorldPosition(new THREE.Vector3());
test("real Hina rig lowers both arms in rest and raises left only during greeting",()=>{
  const {root,nodes}=loadSkeleton();
  const rig=createHinaRigController(root);
  rig.apply(0,0,0,false);
  const rest=pos(nodes,"Left wrist");
  assert.ok(rest.y<1.0 && pos(nodes,"Right wrist").y<1.0);
  rig.apply(2.1,0,0,false);
  const wave=pos(nodes,"Left wrist");
  assert.ok(wave.y>1.25 && wave.x>.23 && pos(nodes,"Right wrist").y<1.0);
  rig.apply(4.5,0,0,false);
  assert.ok(pos(nodes,"Left wrist").y<1.0);
  assert.ok(Math.abs(wave.y-rest.y)>.4);
});
test("same input restores identical local rotations with no pose drift",()=>{
  const {root}=loadSkeleton();const rig=createHinaRigController(root);
  rig.apply(2.2,0,0,false);
  const first=rig.joints.map(b=>b.quaternion.clone());
  for(let i=0;i<12;i++)rig.apply(i*.7,.5,0,false);
  rig.apply(2.2,0,0,false);
  rig.joints.forEach((b,i)=>assert.ok(b.quaternion.clone().normalize().angleTo(first[i].clone().normalize())<1e-6));
});
test("reduced motion stays relaxed, speech and thinking differ from greeting",()=>{
  assert.deepEqual(sampleHinaArms(2,1,1,true),sampleHinaArms(9,0,0,true));
  assert.ok(sampleHinaArms(7,0,1).left.forearm>sampleHinaArms(7,0,0).left.forearm);
  assert.ok(sampleHinaArms(2,0,0).left.forearm>sampleHinaArms(7,0,1).left.forearm);
});
test("thinking hand reaches near chin and idea occurs on thought completion",()=>{
  const {root,nodes}=loadSkeleton();const rig=createHinaRigController(root);
  rig.apply(6,0,1,false);
  const finger=pos(nodes,"MiddleFinger1_L"), head=pos(nodes,"Head");
  assert.ok(finger.y>1.30 && finger.y<head.y+.03 && Math.abs(finger.x)<.18);
  assert.ok(finger.z>head.z+.10,"finger stays in front of face");
  rig.apply(7.3,0,0,false);
  assert.ok(rig.apply(7.6,0,0,false).idea>.5);
  assert.equal(rig.apply(9,0,0,false).idea,0);
});
test("short speech does not wave; sustained speech cues one presenting gesture",()=>{
  const {root}=loadSkeleton();const rig=createHinaRigController(root);
  let out=rig.apply(5,.65,0,false);
  assert.equal(out.explain,0);
  out=rig.apply(5.5,.65,0,false);assert.equal(out.explain,0);
  rig.apply(5.7,0,0,false);rig.apply(6,.65,0,false);
  rig.apply(6.95,.65,0,false);
  out=rig.apply(7.4,.65,0,false);assert.ok(out.explain>.5);
  out=rig.apply(10,.65,0,false);assert.equal(out.explain,0);
});
