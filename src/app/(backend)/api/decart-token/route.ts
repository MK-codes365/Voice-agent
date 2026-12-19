import { createDecartClient } from "@decartai/sdk";
import { NextResponse } from "next/server";
import { DECART_REALTIME_MODEL } from "@/service/decart/decart-common";

export async function GET() {
  const apiKey = process.env.DECART_API_KEY;
  if (!apiKey) {
    console.error("[Api /api/decart-token]", "Did not find DECART_API_KEY");
    return NextResponse.json({ status: 404 });
  }

  const maxSessionSeconds =
    Number(process.env.DECART_MAX_SESSION_SECONDS) || 120;

  const client = createDecartClient({ apiKey });
  const token = await client.tokens.create({
    expiresIn: 300,
    allowedModels: [DECART_REALTIME_MODEL],
    // Hard cap enforced by Decart itself: the session dies server-side even
    // if the client hangs or never calls stop.
    constraints: { realtime: { maxSessionDuration: maxSessionSeconds } },
  });

  return NextResponse.json({
    apiKey: token.apiKey,
    maxSessionSeconds,
  });
}
