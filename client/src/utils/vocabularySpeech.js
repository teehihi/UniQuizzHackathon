export const VOCABULARY_ACCENTS = ['en-US', 'en-GB'];

// Prefer a matching enhanced/natural English voice when the device offers one.
// Never deliberately select a non-English voice for English vocabulary.
export function preferredEnglishVoice(voices, accent = 'en-US') {
  const language = voice => String(voice.lang || '').replace('_', '-').toLowerCase();
  const quality = voice => {
    const name = voice.name || '';
    if (/natural|neural|premium|enhanced/i.test(name)) return 30;
    if (/google|samantha|daniel|ava|allison|serena|oliver|kate/i.test(name)) return 15;
    return 0;
  };
  const english = voices.filter(voice => /^en(?:-|$)/i.test(language(voice)));
  const exact = english.filter(voice => language(voice) === accent.toLowerCase());
  return [...(exact.length ? exact : english)].sort((a, b) =>
    quality(b) - quality(a) || Number(Boolean(b.default)) - Number(Boolean(a.default))
  )[0] || null;
}
