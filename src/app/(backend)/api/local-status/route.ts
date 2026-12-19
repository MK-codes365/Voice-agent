import { NextResponse } from "next/server";
import { OllamaService } from "@/service/ollama";
import { KokoroService } from "@/service/kokoro";
import { PhonemeRecognizer } from "@/service/phoneme-recognizer";
import { WhisperService } from "@/service/whisper";
import { WHISPER_MODEL_ID } from "@/service/whisper/whisper-common";
import {
  KOKORO_DEFAULT_VOICE,
  KOKORO_MODEL_ID,
} from "@/service/kokoro/kokoro-common";
import { PHONEME_MODEL_ID } from "@/service/phoneme-recognizer/phoneme-recognizer-common";

export const dynamic = "force-dynamic";

let warmupStarted = false;

const kickOffWarmup = () => {
  if (warmupStarted) return;
  warmupStarted = true;
  // Warm ONNX sessions in the background while the user picks interview options.
  void Promise.allSettled([
    KokoroService.warmUp(),
    PhonemeRecognizer.warmUp(),
    WhisperService.warmUp(),
  ]);
};

export async function GET() {
  kickOffWarmup();
  const ollama = await OllamaService.checkHealth();

  return NextResponse.json({
    ollama,
    whisper: {
      model: WHISPER_MODEL_ID,
      ready: true,
    },
    kokoro: {
      model: KOKORO_MODEL_ID,
      voice: KOKORO_DEFAULT_VOICE,
      ready: true,
    },
    lipSync: {
      model: PHONEME_MODEL_ID,
      ready: true,
    },
    optionalKeys: {
      decart: Boolean(process.env.DECART_API_KEY),
      openai: Boolean(process.env.OPENAI_API_KEY),
      elevenLabs: Boolean(process.env.ELEVEN_LABS_API_KEY),
    },
  });
}
