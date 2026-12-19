export const PHONEME_MODEL_ID =
  "onnx-community/wav2vec2-lv-60-espeak-cv-ft-ONNX";

export const SAMPLE_RATE = 16000;

export type MouthCue = {
  start: number;
  end: number;
  value: string;
};

export type PhonemeLipSyncResult = {
  mouthCues: MouthCue[];
};

// Historical alias — the client pipeline was written against Rhubarb's
// result shape and the wire format is unchanged.
export type Phoneme = PhonemeLipSyncResult;

export const SILENCE_VISEME = "viseme_sil";

// IPA phoneme → Ready Player Me / Oculus viseme morph-target names.
// Cues carry these names directly; the avatar blends them per frame.
const EXACT_VISEME: Record<string, string> = {
  // bilabial closure
  p: "viseme_PP",
  b: "viseme_PP",
  m: "viseme_PP",
  // labiodental
  f: "viseme_FF",
  v: "viseme_FF",
  // dental / tongue-visible
  θ: "viseme_TH",
  ð: "viseme_TH",
  l: "viseme_TH",
  ɫ: "viseme_TH",
  ʎ: "viseme_TH",
  // alveolar stops
  t: "viseme_DD",
  d: "viseme_DD",
  ɾ: "viseme_DD",
  // velar / glottal
  k: "viseme_kk",
  g: "viseme_kk",
  ɡ: "viseme_kk",
  ŋ: "viseme_kk",
  x: "viseme_kk",
  ɣ: "viseme_kk",
  h: "viseme_kk",
  ʔ: "viseme_kk",
  // postalveolar affricates/fricatives
  ʃ: "viseme_CH",
  ʒ: "viseme_CH",
  tʃ: "viseme_CH",
  dʒ: "viseme_CH",
  // sibilants
  s: "viseme_SS",
  z: "viseme_SS",
  // nasals (non-bilabial)
  n: "viseme_nn",
  ɲ: "viseme_nn",
  // rhotics
  ɹ: "viseme_RR",
  r: "viseme_RR",
  ɾʀ: "viseme_RR",
  ʀ: "viseme_RR",
  ʁ: "viseme_RR",
  ɝ: "viseme_RR",
  ɚ: "viseme_RR",
  // open vowels
  a: "viseme_aa",
  ɑ: "viseme_aa",
  ɐ: "viseme_aa",
  ʌ: "viseme_aa",
  aɪ: "viseme_aa",
  aʊ: "viseme_aa",
  // mid front vowels / schwa
  e: "viseme_E",
  ɛ: "viseme_E",
  æ: "viseme_E",
  eɪ: "viseme_E",
  ə: "viseme_E",
  ɜ: "viseme_E",
  // close front vowels
  i: "viseme_I",
  ɪ: "viseme_I",
  ɨ: "viseme_I",
  j: "viseme_I",
  // rounded back-mid
  o: "viseme_O",
  ɔ: "viseme_O",
  ɒ: "viseme_O",
  oʊ: "viseme_O",
  ɔɪ: "viseme_O",
  əʊ: "viseme_O",
  // rounded close
  u: "viseme_U",
  ʊ: "viseme_U",
  ʉ: "viseme_U",
  y: "viseme_U",
  ø: "viseme_U",
  w: "viseme_U",
};

// Strip stress marks, length marks, ties and diacritics so lookups hit the
// base symbols (the espeak vocab is multilingual and heavily decorated).
const normalize = (phoneme: string) =>
  phoneme.normalize("NFD").replace(/[ˈˌːˑ̀-ͯ‿͡]/g, "");

export const phonemeToViseme = (rawPhoneme: string): string => {
  const phoneme = normalize(rawPhoneme);
  if (!phoneme || phoneme.startsWith("<")) {
    return SILENCE_VISEME;
  }
  const exact = EXACT_VISEME[phoneme] ?? EXACT_VISEME[rawPhoneme];
  if (exact) {
    return exact;
  }
  const base = EXACT_VISEME[phoneme[0]];
  if (base) {
    return base;
  }
  // unknown consonant-ish sound → neutral alveolar shape
  return "viseme_DD";
};
