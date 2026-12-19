import { NextResponse } from "next/server";
import { WhisperService } from "@/service/whisper";

export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { audioBase64?: string };
    if (!body.audioBase64) {
      return NextResponse.json(
        { error: "Missing audioBase64 payload" },
        { status: 400 },
      );
    }

    const pcmBuffer = Buffer.from(body.audioBase64, "base64");
    const result = await WhisperService.transcribePcm(pcmBuffer);

    return NextResponse.json(result);
  } catch (error) {
    console.error("[Api /api/transcribe]", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Local Whisper transcription failed",
      },
      { status: 500 },
    );
  }
}
