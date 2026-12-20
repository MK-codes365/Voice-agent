import {
  pipeline,
  type AutomaticSpeechRecognitionPipeline,
} from "@huggingface/transformers";
import { getOnnxThreadCount } from "@/utils/onnx-threads";
import {
  TranscriptionResult,
  WHISPER_MODEL_ID,
  WHISPER_SAMPLE_RATE,
} from "./whisper-common";

let transcriberPromise: Promise<AutomaticSpeechRecognitionPipeline> | null =
  null;

const getTranscriber = () => {
  if (!transcriberPromise) {
    transcriberPromise = pipeline(
      "automatic-speech-recognition",
      WHISPER_MODEL_ID,
      {
        // Benchmarked on i5-11400H: fp32 AVX-512 with 6 threads is faster
        // and cleaner than q8 (854ms vs 1074ms on 4.95s audio).
        dtype: "fp32",
        session_options: {
          intraOpNumThreads: getOnnxThreadCount(),
          graphOptimizationLevel: "all",
        },
      },
    ) as Promise<AutomaticSpeechRecognitionPipeline>;
  }
  return transcriberPromise;
};

const HALLUCINATION_PATTERNS = [
  /^\[.*\]$/,
  /^\(.*\)$/,
  /^thank you for watching\.?$/i,
  /^thanks for watching\.?$/i,
  /^please subscribe\.?$/i,
  /^subtitles by/i,
];

const cleanTranscript = (raw: string, rms: number): string => {
  const cleaned = raw.replace(/\s+/g, " ").trim();
  if (!cleaned) return "";
  if (HALLUCINATION_PATTERNS.some((re) => re.test(cleaned))) return "";
  // On near-silent clips Whisper often hallucinates single filler words.
  if (rms < 0.008 && cleaned.split(" ").length <= 2) return "";
  return cleaned;
};

const transcribePcm = async (
  pcmAudio: Buffer,
): Promise<TranscriptionResult> => {
  const startedAt = Date.now();
  const sampleCount = Math.floor(pcmAudio.length / 2);
  const audioSeconds = sampleCount / WHISPER_SAMPLE_RATE;

  if (audioSeconds < 0.25) {
    return { text: "", durationMs: 0, rms: 0 };
  }

  const samples = new Float32Array(sampleCount);
  let sumSquares = 0;
  for (let i = 0; i < sampleCount; i++) {
    const val = pcmAudio.readInt16LE(i * 2) / 32768;
    samples[i] = val;
    sumSquares += val * val;
  }
  const rms = Math.sqrt(sumSquares / sampleCount);

  if (rms < 0.003) {
    return { text: "", durationMs: Date.now() - startedAt, rms };
  }

  const transcriber = await getTranscriber();
  const result = await transcriber(samples, {
    chunk_length_s: 30,
    stride_length_s: 5,
  });

  const rawText = Array.isArray(result)
    ? result.map((r) => r.text).join(" ")
    : (result.text ?? "");

  return {
    text: cleanTranscript(rawText, rms),
    durationMs: Date.now() - startedAt,
    rms,
  };
};

export const WhisperService = {
  transcribePcm,
  warmUp: getTranscriber,
};
