// Only existing, verified VRoid facial morphs in Hina's bundled GLB.
// Each expression is dialled relative to neutral, not a model replacement.
export const HINA_FACE_TARGETS = {
  fun: "Fcl_MTH_Fun",
  joy: "Fcl_MTH_Joy",
  eyesJoy: "Fcl_EYE_Joy",
  browJoy: "Fcl_BRW_Joy",
  browSorrow: "Fcl_BRW_Sorrow",
};
const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>{const t=clamp(x);return t*t*(3-2*t);};
const pulse=(time,start,rise,hold,fall)=>{
  const t=time-start;
  if(t<0||t>=rise+hold+fall)return 0;
  if(t<rise)return ease(t/rise);
  if(t<rise+hold)return 1;
  return ease(1-(t-rise-hold)/fall);
};

export function newHinaFace() {
  return {fun:0,joy:0,eyesJoy:0,browJoy:0,browSorrow:0};
}

export function sampleHinaFace(time,speech=0,thinking=0,reducedMotion=false,idea=0) {
  const t=Math.max(0,time), attention=clamp(thinking), energy=clamp(speech);
  if(reducedMotion) return {fun:.12,joy:0,eyesJoy:0,browJoy:0,browSorrow:0};
  // Big smile arrives with the hand wave; then eases back to a friendly
  // listening face. A separate curious brow lift is intentionally non-looping.
  const greeting=pulse(t,.38,.80,1.38,1.13)*(1-attention);
  const aha=clamp(idea)*(1-attention)*(1-greeting);
  const curious=pulse(t,4.18,.32,.36,.55)*(1-attention)*(1-greeting);
  const warm=pulse(t%12.6,9.15,.8,.85,.9)*(1-attention)*(1-greeting);
  const listening=(.14+.18*warm+.10*energy)*(1-attention);
  return {
    fun: listening*(1-greeting)*(1-aha)+.16*greeting+.08*aha+.025*attention,
    joy: .78*greeting+.10*warm*(1-greeting)+.65*aha,
    eyesJoy: (.53*greeting+.18*warm+.06*energy+.18*aha)*(1-attention)*(1-curious),
    browJoy: .24*greeting+.46*curious+.10*warm+.44*aha,
    browSorrow: .25*attention,
  };
}

export function smoothHinaFace(current,target,dt) {
  const next={};
  const factor=1-Math.exp(-Math.max(0,Math.min(.1,dt))*7);
  for(const key of Object.keys(HINA_FACE_TARGETS))next[key]=current[key]+(target[key]-current[key])*factor;
  return next;
}

export function hinaFaceWeights(face,audioEnvelope=0,blink=0) {
  const a=clamp(audioEnvelope), closed=clamp(blink);
  // Reserve the mouth shape budget for audio-driven A. Joy and Fun crossfade
  // out at strong syllables rather than opening two competing shapes.
  const maxMouthSmile=.94*(1-a);
  const requested=Math.max(0,face.fun)+Math.max(0,face.joy);
  const mouthScale=requested>maxMouthSmile?maxMouthSmile/requested:1;
  return {
    fun:clamp(face.fun*mouthScale),
    joy:clamp(face.joy*mouthScale),
    eyesJoy:clamp(face.eyesJoy)*(1-closed),
    browJoy:clamp(face.browJoy)*(1-clamp(face.browSorrow)),
    browSorrow:clamp(face.browSorrow),
  };
}
