import fs from "node:fs/promises";
import path from "node:path";
import {
  AutoTokenizer,
  StyleTextToSpeech2Model,
  Tensor,
  type PreTrainedModel,
  type PreTrainedTokenizer,
} from "@huggingface/transformers";
import { phonemize } from "phonemizer";
import { resampleFloat32ToInt16 } from "@/utils/resample-pcm";
import { getOnnxThreadCount } from "@/utils/onnx-threads";
import {
  KOKORO_DEFAULT_VOICE,
  KOKORO_MODEL_ID,
  KOKORO_OUTPUT_SAMPLE_RATE,
  KokoroTtsResult,
} from "./kokoro-common";

const KOKORO_SAMPLE_RATE = 24000;
const STYLE_DIM = 256;
const MAX_STYLE_INDEX = 509;
const VOICE_CACHE_DIR = path.join(process.cwd(), ".cache", "kokoro-voices");

let modelPromise: Promise<{
  model: PreTrainedModel;
  tokenizer: PreTrainedTokenizer;
}> | null = null;

const voiceCache = new Map<string, Float32Array>();

const getModel = () => {
  if (!modelPromise) {
    modelPromise = (async () => {
      // Benchmarked on Tiger Lake i5-11400H: fp32 AVX-512 with 6 threads runs
      // 4.2x faster than q8 (1.07s vs 4.54s for 3.7s of speech) with cleaner audio.
      const [model, tokenizer] = await Promise.all([
        StyleTextToSpeech2Model.from_pretrained(KOKORO_MODEL_ID, {
          dtype: "fp32",
          session_options: {
            intraOpNumThreads: getOnnxThreadCount(),
            graphOptimizationLevel: "all",
          },
        }),
        AutoTokenizer.from_pretrained(KOKORO_MODEL_ID),
      ]);
      return { model, tokenizer };
    })();
  }
  return modelPromise;
};

const getVoiceData = async (voiceId: string): Promise<Float32Array> => {
  const cached = voiceCache.get(voiceId);
  if (cached) return cached;

  const localPath = path.join(VOICE_CACHE_DIR, `${voiceId}.bin`);
  let data: Float32Array;

  try {
    const fileBuf = await fs.readFile(localPath);
    const copied = new Uint8Array(fileBuf);
    data = new Float32Array(copied.buffer);
  } catch {
    const url = `https://huggingface.co/${KOKORO_MODEL_ID}/resolve/main/voices/${voiceId}.bin`;
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(
        `Could not download Kokoro voice "${voiceId}" (HTTP ${response.status})`,
      );
    }
    const arrayBuffer = await response.arrayBuffer();
    await fs.mkdir(VOICE_CACHE_DIR, { recursive: true }).catch(() => {});
    await fs.writeFile(localPath, Buffer.from(arrayBuffer)).catch(() => {});
    data = new Float32Array(arrayBuffer);
  }

  voiceCache.set(voiceId, data);
  return data;
};

const normalizeTextForSpeech = (text: string) =>
  text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2014|\u2013/g, ", ")
    .replace(/\b(e\.g\.|i\.e\.)/gi, (m) =>
      m.toLowerCase() === "e.g." ? "for example" : "that is",
    )
    .replace(/\s+/g, " ")
    .trim();

const splitIntoChunks = (text: string, maxChars = 220): string[] => {
  const sentences = text.match(/[^.!?]+[.!?]*/g) ?? [text];
  const chunks: string[] = [];
  let current = "";

  for (const rawSentence of sentences) {
    const sentence = rawSentence.trim();
    if (!sentence) continue;
    if (!current) {
      current = sentence;
    } else if (current.length + 1 + sentence.length <= maxChars) {
      current = `${current} ${sentence}`;
    } else {
      chunks.push(current);
      current = sentence;
    }
  }
  if (current) chunks.push(current);
  return chunks;
};

const textToPhonemes = async (
  text: string,
  voiceId: string,
): Promise<string> => {
  const lang = voiceId.startsWith("b") ? "en-gb" : "en-us";
  const result = await phonemize(text, lang);
  const joined = Array.isArray(result) ? result.join(" ") : String(result);

  // Align eSpeak output symbols with Kokoro's vocabulary (same rules as kokoro-js).
  return joined
    .replace(/kəkˈoːɹoʊ/g, "kˈoʊkəɹoʊ")
    .replace(/kəkˈɔːɹəʊ/g, "kˈəʊkəɹəʊ")
    .replace(/ʲ/g, "j")
    .replace(/r/g, "ɹ")
    .replace(/x/g, "k")
    .replace(/ɬ/g, "l")
    .replace(/(?<=[a-zɹː])(?=hˈʌndɹɪd)/g, " ")
    .replace(/ z(?=[;:,.!?¡¿—…"«»“” ]|$)/g, "z")
    .replace(/\s+/g, " ")
    .trim();
};

const synthesizeChunk = async (
  text: string,
  voiceId: string,
  speed: number,
): Promise<Float32Array> => {
  const [{ model, tokenizer }, voiceData, phonemes] = await Promise.all([
    getModel(),
    getVoiceData(voiceId),
    textToPhonemes(text, voiceId),
  ]);

  if (!phonemes) {
    return new Float32Array(0);
  }

  const { input_ids } = tokenizer(phonemes, { truncation: true });
  const rawTokens = Math.max((input_ids.dims.at(-1) ?? 2) - 2, 0);
  const styleIndex = Math.min(rawTokens, MAX_STYLE_INDEX);
  const offset = styleIndex * STYLE_DIM;
  const styleVector = voiceData.slice(offset, offset + STYLE_DIM);

  const output = await model({
    input_ids,
    style: new Tensor("float32", styleVector, [1, STYLE_DIM]),
    speed: new Tensor("float32", [speed], [1]),
  });

  const waveform = output.waveform as Tensor;
  return waveform.data as Float32Array;
};

const synthesizeSpeech = async (
  text: string,
  options?: { voice?: string; speed?: number },
): Promise<KokoroTtsResult> => {
  const voiceId = options?.voice ?? KOKORO_DEFAULT_VOICE;
  const speed = options?.speed ?? 1.06;
  const normalized = normalizeTextForSpeech(text);
  if (!normalized) {
    return {
      pcm16k: Buffer.alloc(0),
      sampleRate: KOKORO_OUTPUT_SAMPLE_RATE,
      durationMs: 0,
    };
  }

  const chunks = splitIntoChunks(normalized);
  const waveParts: Float32Array[] = [];
  let totalSamples = 0;
  const gapSamples = Math.floor(KOKORO_SAMPLE_RATE * 0.12);

  for (let i = 0; i < chunks.length; i++) {
    const part = await synthesizeChunk(chunks[i], voiceId, speed);
    if (part.length === 0) continue;
    waveParts.push(part);
    totalSamples += part.length;
    if (i < chunks.length - 1) {
      totalSamples += gapSamples;
    }
  }

  const merged24k = new Float32Array(totalSamples);
  let cursor = 0;
  for (let i = 0; i < waveParts.length; i++) {
    merged24k.set(waveParts[i], cursor);
    cursor += waveParts[i].length;
    if (i < waveParts.length - 1) {
      cursor += gapSamples;
    }
  }

  const int16 = resampleFloat32ToInt16(
    merged24k,
    KOKORO_SAMPLE_RATE,
    KOKORO_OUTPUT_SAMPLE_RATE,
  );
  const pcm16k = Buffer.from(int16.buffer, int16.byteOffset, int16.byteLength);
  const durationMs = Math.round(
    (int16.length / KOKORO_OUTPUT_SAMPLE_RATE) * 1000,
  );

  return {
    pcm16k,
    sampleRate: KOKORO_OUTPUT_SAMPLE_RATE,
    durationMs,
  };
};

export const KokoroService = {
  synthesizeSpeech,
  warmUp: async () => {
    await Promise.all([getModel(), getVoiceData(KOKORO_DEFAULT_VOICE)]);
  },
};
