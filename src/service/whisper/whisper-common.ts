export const WHISPER_MODEL_ID =
  process.env.WHISPER_MODEL_ID || "onnx-community/whisper-base.en";

export const WHISPER_SAMPLE_RATE = 16000;

export type TranscriptionResult = {
  text: string;
  durationMs: number;
  rms: number;
};
