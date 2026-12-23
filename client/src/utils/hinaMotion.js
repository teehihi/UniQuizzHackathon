// Animation offsets are degrees in the character's upright +Z-forward space.
// Small angles preserve Hina's authored pose and skin weights.
const wave = (time, period, offset = 0) => Math.sin(time * 2 * Math.PI / period + offset);
const easePulse = (time, start, duration) => {
  const p = (time - start) / duration;
  return p > 0 && p < 1 ? Math.sin(Math.PI * p) ** 2 : 0;
};

export function sampleHinaMotion(time, speech = 0, reducedMotion = false, thinking = 0) {
  if (reducedMotion) return { spine: [0,0,0], chest: [0,0,0], neck: [0,0,0], head: [0,0,0], shoulder: 0, ear: 0, smile: 0 };
  const t = Math.max(0, time);
  const energy = Math.max(0, Math.min(1, speech));
  // Independent cycles make the character feel alive, without a mechanical up/down loop.
  const breath = wave(t, 4.6);
  const weight = .7 * wave(t, 8.3) + .3 * wave(t, 12.7, .8);
  const curiosity = .65 * wave(t, 10.9, .7) + .35 * wave(t, 17.3);
  const attention = Math.max(0, Math.min(1, thinking));
  const greeting = easePulse(t, .35, 2.1) * (1 - attention);
  const perk = easePulse(t % 16.7, 10.2, 1.2);
  const talk = energy * wave(t, 2.8, .3);
  return {
    spine: [-.45 * breath, .65 * weight, 1.1 * weight],
    chest: [1.1 * breath, -.35 * weight, .65 * weight],
    neck: [1.1 * greeting + .45 * talk, .55 * curiosity, -.9 * weight],
    head: [2.7 * greeting + .8 * breath + .7 * talk + 2.4 * attention, 2.9 * curiosity * (1 - .5 * attention), 4.7 * curiosity + 3.4 * greeting - 2.2 * attention],
    shoulder: .75 * breath + 1.15 * greeting + .5 * energy,
    ear: 2.1 * greeting + 3.5 * perk + .5 * weight,
    smile: (.07 + .14 * greeting + .09 * perk) * (1 - .8 * energy),
  };
}

// Asymmetric blink: close quickly, open more gently; no repeated periodic pulse.
export function blinkWeight(now, nextBlink) {
  const elapsed = now - nextBlink;
  if (elapsed < 0 || elapsed >= .23) return 0;
  if (elapsed < .075) return Math.sin((elapsed / .075) * Math.PI / 2);
  const p = (elapsed - .075) / .155;
  return .5 + .5 * Math.cos(Math.PI * p);
}
