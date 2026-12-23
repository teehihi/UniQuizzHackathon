// Volume envelope: a real PCM-derived mouth opening, not phoneme recognition.
export const mouthFromPCM = (samples) => {
  if (!samples?.length) return 0;
  const rms = Math.sqrt(samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length);
  return Math.max(0, Math.min(1, (rms - 0.014) * 7));
};
export const smoothMouth = (current, target, dt) =>
  current + (target - current) * (1 - Math.exp(-Math.max(0, dt) * (target > current ? 21 : 13)));
