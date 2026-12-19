import { NextResponse } from "next/server";
import { OllamaService } from "@/service/ollama";
import { KokoroService } from "@/service/kokoro";
import { PhonemeRecognizer } from "@/service/phoneme-recognizer";
import {
  DEFAULT_INTERVIEW_CONFIG,
  InterviewConfig,
  InterviewTurn,
} from "@/constants/interviewer";

export const maxDuration = 120;

type InterviewRequestBody = {
  action?: "start" | "reply" | "debrief";
  config?: Partial<InterviewConfig>;
  history?: InterviewTurn[];
  message?: string;
  stream?: boolean;
};

const synthesizeWithLipSync = async (text: string) => {
  let audioBase64 = "";
  let mouthCues:
    | Awaited<ReturnType<typeof PhonemeRecognizer.getLipSync>>
    | undefined;
  let ttsError: string | undefined;
  let ttsMs = 0;
  let lipMs = 0;

  try {
    const tTts = Date.now();
    const { pcm16k } = await KokoroService.synthesizeSpeech(text);
    ttsMs = Date.now() - tTts;
    if (pcm16k.length > 0) {
      audioBase64 = pcm16k.toString("base64");
      try {
        const tLip = Date.now();
        mouthCues = await PhonemeRecognizer.getLipSync(pcm16k);
        lipMs = Date.now() - tLip;
      } catch (lipErr) {
        console.error("[Api /api/interview] Lip-sync warning:", lipErr);
      }
    }
  } catch (err) {
    console.error("[Api /api/interview] Kokoro TTS warning:", err);
    ttsError = err instanceof Error ? err.message : "Local Kokoro TTS failed";
  }

  return { audioBase64, mouthCues, ttsMs, lipMs, ttsError };
};

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as InterviewRequestBody;
    const action = body.action ?? "reply";
    const config: InterviewConfig = {
      ...DEFAULT_INTERVIEW_CONFIG,
      ...body.config,
      targetRole:
        body.config?.targetRole?.trim() || DEFAULT_INTERVIEW_CONFIG.targetRole,
    };
    const history = Array.isArray(body.history) ? body.history : [];

    if (action === "debrief") {
      const debrief = await OllamaService.generateDebrief({ config, history });
      return NextResponse.json({ debrief });
    }

    if (body.stream) {
      const encoder = new TextEncoder();
      const requestStart = Date.now();

      const stream = new ReadableStream<Uint8Array>({
        async start(controller) {
          const send = (payload: Record<string, unknown>) => {
            try {
              controller.enqueue(
                encoder.encode(`${JSON.stringify(payload)}\n`),
              );
            } catch {
              // Client aborted the stream (e.g. barge-in interruption).
            }
          };

          // Serialize synthesis so sentences always leave in exact order 0,1,2...
          // while Ollama keeps streaming tokens concurrently.
          let synthesisChain = Promise.resolve();
          let currentMeta = {
            facialExpression: "default",
            animation: "TalkingOne",
            stageNote: "Evaluating response",
            phase: "intro",
            model: OllamaService.resolveModelForConfig(config),
          };
          let firstAudioMs: number | null = null;
          let totalTtsMs = 0;
          let totalLipMs = 0;
          let metaMs = 0;

          try {
            const finalReply = await OllamaService.streamInterviewReply({
              config,
              history,
              userMessage: body.message,
              isOpening: action === "start",
              signal: req.signal,
              onMeta: (meta, elapsed) => {
                currentMeta = meta;
                metaMs = elapsed;
                send({
                  type: "meta",
                  ...meta,
                  metaMs: elapsed,
                });
              },
              onSentence: (sentence, index) => {
                synthesisChain = synthesisChain.then(async () => {
                  if (req.signal.aborted) return;
                  const synth = await synthesizeWithLipSync(sentence);
                  totalTtsMs += synth.ttsMs;
                  totalLipMs += synth.lipMs;
                  if (firstAudioMs === null && synth.audioBase64) {
                    firstAudioMs = Date.now() - requestStart;
                  }
                  send({
                    type: "chunk",
                    index,
                    text: sentence,
                    facialExpression: currentMeta.facialExpression,
                    animation: currentMeta.animation,
                    audioBase64: synth.audioBase64,
                    mouthCues: synth.mouthCues,
                    ttsMs: synth.ttsMs,
                    lipMs: synth.lipMs,
                    firstAudioMs,
                    ...(synth.ttsError ? { ttsError: synth.ttsError } : {}),
                  });
                });
              },
            });

            await synthesisChain;

            send({
              type: "done",
              ...finalReply,
              timings: {
                metaMs,
                llmMs: finalReply.llmMs ?? 0,
                ttsMs: totalTtsMs,
                lipMs: totalLipMs,
                firstAudioMs: firstAudioMs ?? Date.now() - requestStart,
                totalMs: Date.now() - requestStart,
              },
            });
          } catch (error) {
            if (!req.signal.aborted) {
              console.error("[Api /api/interview] stream error:", error);
              send({
                type: "error",
                error:
                  error instanceof Error
                    ? error.message
                    : "Local streaming interview failed",
              });
            }
          } finally {
            try {
              controller.close();
            } catch {
              // Already closed.
            }
          }
        },
      });

      return new Response(stream, {
        headers: {
          "Content-Type": "application/x-ndjson; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
        },
      });
    }

    const tStart = Date.now();
    const reply = await OllamaService.generateInterviewReply({
      config,
      history,
      userMessage: body.message,
      isOpening: action === "start",
    });
    const llmMs = Date.now() - tStart;

    const synth = await synthesizeWithLipSync(reply.text);

    return NextResponse.json({
      ...reply,
      audioBase64: synth.audioBase64,
      mouthCues: synth.mouthCues,
      timings: {
        llmMs,
        ttsMs: synth.ttsMs,
        lipMs: synth.lipMs,
        totalMs: Date.now() - tStart,
      },
      ...(synth.ttsError ? { ttsError: synth.ttsError } : {}),
    });
  } catch (error) {
    console.error("[Api /api/interview]", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Local interviewer pipeline failed",
      },
      { status: 500 },
    );
  }
}
