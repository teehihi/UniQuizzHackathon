// Learner-facing voice list: only configured server presets and installed Vietnamese voices.
export function vietnameseVoices(voices = []) {
  return Array.from(voices).filter(voice =>
    /^vi(?:[-_]|$)/i.test(voice.lang || "") || /vietnam(?:ese)?/i.test(voice.name || "")
  );
}

export function mentorVoiceOptions({ azureVoices = [], vieNeuVoice = "", browserVoices = [] } = {}) {
  const result = azureVoices.map(({ id, label }) => ({ engine: "azure", voiceName: id, label, id: "azure:" + id }));
  if (vieNeuVoice) result.push({ engine: "vieneu", voiceName: vieNeuVoice, label: vieNeuVoice, id: "vieneu:" + vieNeuVoice });
  const voices = vietnameseVoices(browserVoices);
  const females = voices.filter(v => /HoaiMy|Hoài My|Linh|female/i.test(v.name || ""));
  for (const voice of (females.length ? females : voices)) {
    if (result.some(item => item.id === "web-speech:" + voice.name)) continue;
    result.push({ engine: "web-speech", voiceName: voice.name, label: voice.name + " (thiết bị)", id: "web-speech:" + voice.name });
  }
  return result;
}

export function chooseMentorVoice(preference, capabilities) {
  const options = mentorVoiceOptions(capabilities);
  const saved = options.find(voice => voice.engine === preference?.engine && voice.voiceName === preference?.voiceName);
  return saved || options[0] || null;
}
