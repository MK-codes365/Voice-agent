export const KOKORO_MODEL_ID =
  process.env.KOKORO_MODEL_ID || "onnx-community/Kokoro-82M-v1.0-ONNX";

// Professional, calm male interviewer voice options in Kokoro-82M:
// am_michael, am_adam, am_fenrir, bm_george, bm_daniel
export const KOKORO_DEFAULT_VOICE = process.env.KOKORO_VOICE || "bm_daniel";

export const KOKORO_OUTPUT_SAMPLE_RATE = 16000;

export type KokoroTtsResult = {
  pcm16k: Buffer;
  sampleRate: typeof KOKORO_OUTPUT_SAMPLE_RATE;
  durationMs: number;
};
