import { NextResponse } from "next/server";
import { PhonemeRecognizer } from "@/service/phoneme-recognizer";

export async function POST(req: Request) {
  const request = await req.json();
  const audioPayload = request.audioPayload as string;

  const pcmAudio = Buffer.from(audioPayload, "base64");
  const mouthCues = await PhonemeRecognizer.getLipSync(pcmAudio);

  return NextResponse.json({
    mouthCues,
  });
}
