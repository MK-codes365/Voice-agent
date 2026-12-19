import { generateObject, type Message } from "ai";
import { NextResponse } from "next/server";
import { openai } from "@ai-sdk/openai";
import { z } from "zod";
import { ElevenLabs } from "@/service/eleven-labs";
import { streamToPcm } from "@/utils/stream-to-pcm";
import {
  INTERVIEW_ANIMATIONS,
  INTERVIEW_EXPRESSIONS,
} from "@/constants/interviewer";

export const maxDuration = 30;
const system = `You are Daniel, a calm, sharp, observant Hiring Manager & Principal Software Engineer conducting a live Software Tech + HR interview.
Always respond with JSON matching the schema: text (1-3 short spoken sentences, no markdown), facialExpression, and animation.
Stay in character, probe specifics and trade-offs in technical questions, push for STAR depth in behavioral questions, and use neutral/skeptical/thinking expressions naturally instead of smiling constantly.`;

export async function POST(req: Request) {
  try {
    const request = await req.json();
    const message = request.message as Message;

    const { object: result } = await generateObject({
      model: openai("gpt-4o"),
      system,
      schema: z.object({
        text: z.string(),
        facialExpression: z.enum(INTERVIEW_EXPRESSIONS),
        animation: z.enum(INTERVIEW_ANIMATIONS),
      }),
      prompt: `Respond as Daniel to the candidate: ${message}`,
    });

    const speechAsStream = await ElevenLabs.convertTextToSpeech({
      text: result.text,
    });

    const pcmBuffer = await streamToPcm(speechAsStream);
    const audioBase64 = pcmBuffer.toString("base64");

    return NextResponse.json({
      ...result,
      audioBase64,
    });
  } catch (error) {
    console.error("Error in streaming route:", error);
    return NextResponse.json({ status: 500 });
  }
}
