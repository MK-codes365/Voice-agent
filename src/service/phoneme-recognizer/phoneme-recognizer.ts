import {
  AutoProcessor,
  Wav2Vec2ForCTC,
  type Processor,
  type PreTrainedModel,
} from "@huggingface/transformers";
import vocab from "./phoneme-vocab.json";
import { getOnnxThreadCount } from "@/utils/onnx-threads";
import {
  MouthCue,
  PHONEME_MODEL_ID,
  PhonemeLipSyncResult,
  SAMPLE_RATE,
  SILENCE_VISEME,
  phonemeToViseme,
} from "./phoneme-recognizer-common";

const idToPhoneme = new Map<number, string>(
  Object.entries(vocab as Record<string, number>).map(([phoneme, id]) => [
    id,
    phoneme,
  ]),
);

let modelPromise: Promise<{
  processor: Processor;
  model: PreTrainedModel;
}> | null = null;

// Loaded once per server process (~330MB q8 ONNX, downloaded to the
// transformers.js cache on first use), then every call is pure CPU inference.
const getModel = () => {
  if (!modelPromise) {
    modelPromise = (async () => {
      const processor = await AutoProcessor.from_pretrained(PHONEME_MODEL_ID);
      const model = await Wav2Vec2ForCTC.from_pretrained(PHONEME_MODEL_ID, {
        dtype: "q8",
        session_options: {
          intraOpNumThreads: getOnnxThreadCount(),
          graphOptimizationLevel: "all",
        },
      });
      return { processor, model };
    })();
  }
  return modelPromise;
};

const MERGE_GAP_SECONDS = 0.04;

const getLipSync = async (
  pcmAudio: Buffer,
): Promise<PhonemeLipSyncResult> => {
  const sampleCount = Math.floor(pcmAudio.length / 2);
  const seconds = sampleCount / SAMPLE_RATE;
  if (seconds < 0.05) {
    return { mouthCues: [] };
  }

  const pcm = new Float32Array(sampleCount);
  for (let i = 0; i < sampleCount; i++) {
    pcm[i] = pcmAudio.readInt16LE(i * 2) / 32768;
  }

  const { processor, model } = await getModel();
  const inputs = await processor(pcm);
  const { logits } = await model(inputs);

  const [, frames, vocabSize] = logits.dims as [number, number, number];
  const data = logits.data as Float32Array;
  const frameSeconds = seconds / frames;

  // CTC decode: per-frame argmax, collapse repeats, drop blanks (id 0),
  // track each phoneme's frame span for timing.
  const cues: MouthCue[] = [];
  let prevTokenId = -1;
  for (let frame = 0; frame < frames; frame++) {
    let tokenId = 0;
    let bestLogit = -Infinity;
    for (let v = 0; v < vocabSize; v++) {
      const logit = data[frame * vocabSize + v];
      if (logit > bestLogit) {
        bestLogit = logit;
        tokenId = v;
      }
    }

    if (tokenId !== 0) {
      const start = frame * frameSeconds;
      const end = (frame + 1) * frameSeconds;
      const viseme = phonemeToViseme(idToPhoneme.get(tokenId) ?? "");
      const last = cues[cues.length - 1];

      if (tokenId === prevTokenId && last) {
        last.end = end;
      } else if (
        last &&
        last.value === viseme &&
        start - last.end <= MERGE_GAP_SECONDS
      ) {
        last.end = end;
      } else {
        cues.push({ start, end, value: viseme });
      }
    }
    prevTokenId = tokenId;
  }

  const rounded = cues
    .filter((cue) => cue.value !== SILENCE_VISEME)
    .map((cue) => ({
      start: Number(cue.start.toFixed(3)),
      end: Number(cue.end.toFixed(3)),
      value: cue.value,
    }));

  return { mouthCues: rounded };
};

export const PhonemeRecognizer = {
  getLipSync,
  warmUp: getModel,
};
