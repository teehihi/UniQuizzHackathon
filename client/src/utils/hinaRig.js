import * as THREE from "three";
import { sampleHinaMotion } from "./hinaMotion.js";

const norm = name => name.toLowerCase().replace(/[^a-z0-9]/g, "");
const rad = THREE.MathUtils.degToRad;
const clamp = n => Math.max(0, Math.min(1, n));
const ease = n => { const x=clamp(n); return x*x*(3-2*x); };
const lerp = (a,b,t) => a+(b-a)*t;
const smoothWindow = (time, start, rise, hold, fall) => {
  const t=time-start;
  if(t<0 || t>=rise+hold+fall) return 0;
  if(t<rise) return ease(t/rise);
  if(t<rise+hold) return 1;
  return ease(1-(t-rise-hold)/fall);
};

// One greeting: anticipate, lift, wave with elbow quiet, recover. Then rest.
// Speaking and thinking have different arm shapes; no permanent raised hand.
export function sampleHinaArms(time, speech=0, thinking=0, reducedMotion=false, explainCue=0) {
  const t=Math.max(0,time);
  const ready = reducedMotion ? 0 : smoothWindow(t,.38,.70,.24,.35);
  const greeting = reducedMotion ? 0 : smoothWindow(t,.80,.78,1.62,.92);
  const waveAmount = reducedMotion ? 0 : smoothWindow(t,1.65,.24,1.12,.28);
  const waveArc = waveAmount * Math.sin((t-1.65)*Math.PI*2/0.72);
  const thought = reducedMotion ? 0 : clamp(thinking)*(1-greeting);
  const explain = reducedMotion ? 0 : clamp(explainCue)*(1-greeting)*(1-thought);
  const left = {
    upper: 27 + 20*greeting + 2*ready + 19*thought + 13*explain,
    forearm: 13 + 139*greeting + 6*ready + 128*thought + 75*explain,
    side: -.05 + .20*greeting + .18*explain - .40*thought,
    wave: waveArc * 16,
    palm: greeting, thought, explain,
    curl: lerp(lerp(1,.22,greeting),.64,thought)*(1-.42*explain),
  };
  const right = {
    upper: 26 + 1.8*explain,
    forearm: 14 + 14*explain,
    side: -.07 + .03*explain,
    wave: 0, palm: 0, thought:0, explain:0, curl: .92,
  };
  return { left, right };
}

// All rotations are recalculated from the original bind pose every frame.
// No additive drift; calibrated against actual Hina GLB upper arm/elbow/wrist.
export function createHinaRigController(root) {
  const rig=new Map();
  const delta=new THREE.Quaternion(), localDelta=new THREE.Quaternion(), euler=new THREE.Euler();
  const parentWorld=new THREE.Quaternion(), desiredWorld=new THREE.Quaternion(), currentWorld=new THREE.Quaternion();
  const correction=new THREE.Quaternion(), boneY=new THREE.Vector3(0,1,0), aimDirection=new THREE.Vector3(), worldY=new THREE.Vector3();
  const xAxis=new THREE.Vector3(), yAxis=new THREE.Vector3(), zAxis=new THREE.Vector3(), sideAxis=new THREE.Vector3(), matrix=new THREE.Matrix4();
  root.updateMatrixWorld(true);
  root.traverse(obj=>{
    if (!obj.isBone) return;
    const world=obj.getWorldQuaternion(new THREE.Quaternion());
    rig.set(norm(obj.name),{bone:obj,rest:obj.quaternion.clone(),world,inverseWorld:world.clone().invert()});
  });
  const get=name=>rig.get(norm(name));
  let lastTime=-1, thinkingActive=false, ideaAt=-100, voiceSince=-1, explainAt=-100, explainedThisTurn=false;
  const acting=(t,speech,thinking)=>{
    if(t<lastTime){thinkingActive=false;ideaAt=-100;voiceSince=-1;explainAt=-100;explainedThisTurn=false;}
    lastTime=t;
    if(thinking>.68)thinkingActive=true;
    if(thinkingActive&&thinking<.18){ideaAt=t;thinkingActive=false;}
    if(speech>.23){
      if(voiceSince<0)voiceSince=t;
      // Wait for a phrase, then present once. Short replies and syllable gaps
      // do not restart the arm; a long explanation may gesture again later.
      if(t-voiceSince>.85 && t-explainAt>6.3 && (t>4.3 || !explainedThisTurn)){
        explainAt=t;explainedThisTurn=true;
      }
    }else if(speech<.10){voiceSince=-1;explainedThisTurn=false;}
    return {idea:smoothWindow(t,ideaAt,.22,.48,.78),explain:smoothWindow(t,explainAt,.55,.90,.78)};
  };
  const bindRotate=(name,angles)=>{
    const entry=get(name); if(!entry)return;
    euler.set(rad(angles[0]),rad(angles[1]),rad(angles[2]),"XYZ");
    delta.setFromEuler(euler);
    localDelta.copy(entry.inverseWorld).multiply(delta).multiply(entry.world);
    entry.bone.quaternion.copy(entry.rest).multiply(localDelta).normalize();
  };
  const setWorld=(bone,worldRotation)=>{
    bone.parent?.getWorldQuaternion(parentWorld);
    bone.quaternion.copy(parentWorld.invert()).multiply(worldRotation).normalize();
    bone.updateWorldMatrix(true,true);
  };
  const aim=(name,direction)=>{
    const entry=get(name); if(!entry)return;
    entry.bone.quaternion.copy(entry.rest);
    entry.bone.getWorldQuaternion(currentWorld);
    worldY.copy(boneY).applyQuaternion(currentWorld).normalize();
    correction.setFromUnitVectors(worldY,direction);
    desiredWorld.copy(correction).multiply(currentWorld);
    setWorld(entry.bone,desiredWorld);
  };
  const wrist=(name,armDir,sign,pose)=>{
    const entry=get(name); if(!entry)return;
    // Hand Y axis follows the forearm at rest; in a wave it bends gently
    // sideways at the wrist instead of rotating the entire shoulder.
    yAxis.copy(armDir);
    if(pose.thought) yAxis.lerp(new THREE.Vector3(-sign*.64,.76,.04).normalize(),pose.thought).normalize();
    if(pose.explain) yAxis.lerp(new THREE.Vector3(sign*.40,.04,.91).normalize(),pose.explain).normalize();
    if(pose.wave) yAxis.applyAxisAngle(new THREE.Vector3(0,0,1),rad(pose.wave));
    sideAxis.set(sign,0,0);
    zAxis.copy(sideAxis).lerp(new THREE.Vector3(0,0,-1),clamp(pose.palm));
    // Back of hand faces forward at the chin; open palm faces upward when presenting.
    if(pose.thought) zAxis.lerp(new THREE.Vector3(0,0,1),pose.thought);
    if(pose.explain) zAxis.lerp(new THREE.Vector3(0,-1,0),pose.explain);
    zAxis.addScaledVector(yAxis,-zAxis.dot(yAxis));
    if(zAxis.lengthSq()<1e-5) zAxis.set(0,0,-1);
    zAxis.normalize();xAxis.crossVectors(yAxis,zAxis).normalize();
    zAxis.crossVectors(xAxis,yAxis).normalize();
    matrix.makeBasis(xAxis,yAxis,zAxis);
    desiredWorld.setFromRotationMatrix(matrix);
    setWorld(entry.bone,desiredWorld);
  };
  const curl=(side,amount,thought=0)=>{
    const groups=[["IndexFinger",[12,23,13]],["MiddleFinger",[15,31,19]],["RingFinger",[20,38,24]],["LittleFinger",[24,45,29]]];
    for(const [finger,bends] of groups) for(let i=0;i<3;i++){
      const entry=get(finger+(i+1)+"_"+side);
      if(entry) entry.bone.quaternion.copy(entry.rest).multiply(delta.setFromAxisAngle(new THREE.Vector3(1,0,0),rad(-bends[i]*amount*(finger==="IndexFinger"?1-.60*thought:1)))).normalize();
    }
    // Thumb is already opposed in the original Hina rig; only soften its hinge.
    for(const i of [1,2]){
      const entry=get("Thumb"+i+"_"+side);
      if(entry) entry.bone.quaternion.copy(entry.rest).multiply(delta.setFromAxisAngle(new THREE.Vector3(1,0,0),rad(-8*amount))).normalize();
    }
  };
  const applyArm=(name,sign,pose)=>{
    const theta=rad(pose.upper);
    aimDirection.set(sign*Math.sin(theta),-Math.cos(theta),.105).normalize();
    aim(name+" arm",aimDirection);
    const phi=rad(pose.forearm);
    aimDirection.set(sign*pose.side,-Math.cos(phi),Math.sin(phi)).normalize();
    aim(name+" elbow",aimDirection);
    wrist(name+" wrist",aimDirection,sign,pose);
    curl(sign>0?"L":"R",pose.curl,pose.thought);
  };
  return {
    apply(time,speech,thinking,reducedMotion,body=true){
      const cue=acting(time,speech,thinking);
      const pose=sampleHinaMotion(time,speech,reducedMotion,thinking);
      if(body){
        bindRotate("Spine",pose.spine);bindRotate("Chest",pose.chest);
        bindRotate("Neck",pose.neck);bindRotate("Head",pose.head);
        bindRotate("Left shoulder",[0,0,pose.shoulder]);bindRotate("Right shoulder",[0,0,-pose.shoulder]);
        bindRotate("J_Opt_L_CatEar1_01",[0,0,-pose.ear]);bindRotate("J_Opt_R_CatEar1_01",[0,0,pose.ear]);
        // Thinking gaze glances slightly up/side; idea comes back to the learner.
        const gaze=reducedMotion?0:thinking*(1-cue.idea);
        bindRotate("Eye_L",[-3*gaze,-5*gaze,0]);bindRotate("Eye_R",[-3*gaze,-5*gaze,0]);
      }
      const arms=sampleHinaArms(time,speech,thinking,reducedMotion,cue.explain);
      // Only calibrated humanoid rig is retargeted. Unknown model overrides keep their authored pose.
      if(["Left arm","Left elbow","Left wrist","Right arm","Right elbow","Right wrist"].every(get)){
        applyArm("Left",1,arms.left);
        applyArm("Right",-1,arms.right);
      }
      return {...pose,idea:reducedMotion?0:cue.idea,explain:reducedMotion?0:cue.explain};
    },
    joints:[...rig.values()].map(entry=>entry.bone),
  };
}
