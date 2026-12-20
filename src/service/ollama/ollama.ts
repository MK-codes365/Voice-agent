import { z } from "zod";
import {
  INTERVIEW_ANIMATIONS,
  INTERVIEW_EXPRESSIONS,
  INTERVIEW_LEVEL_LABELS,
  INTERVIEW_MODE_LABELS,
  INTERVIEW_MODEL_PROFILE_LABELS,
  INTERVIEW_TRACK_LABELS,
  InterviewConfig,
  InterviewDebrief,
  InterviewPhase,
  InterviewTurn,
} from "@/constants/interviewer";
import {
  GenerateDebriefOptions,
  GenerateInterviewReplyOptions,
  InterviewReplyMeta,
  InterviewReplyResult,
  OllamaHealth,
  StreamInterviewReplyOptions,
} from "./ollama-common";

const DEFAULT_BASE_URL = "http://127.0.0.1:11434";
const DEFAULT_MODEL = "qwen2.5:3b";
const DEFAULT_DEBRIEF_MODEL = "qwen2.5:3b";

export const getOllamaConfig = () => ({
  baseUrl: (process.env.OLLAMA_BASE_URL || DEFAULT_BASE_URL).replace(
    /\/+$/,
    "",
  ),
  model: process.env.OLLAMA_MODEL || DEFAULT_MODEL,
  debriefModel: process.env.OLLAMA_DEBRIEF_MODEL || DEFAULT_DEBRIEF_MODEL,
});

export const resolveModelForConfig = (
  config: InterviewConfig,
  override?: string,
) => {
  if (override) return override;
  if (process.env.OLLAMA_MODEL) return process.env.OLLAMA_MODEL;
  const profile = config.modelProfile ?? "balanced";
  return INTERVIEW_MODEL_PROFILE_LABELS[profile].model;
};

const replySchema = z.object({
  facialExpression: z.enum(INTERVIEW_EXPRESSIONS),
  animation: z.enum(INTERVIEW_ANIMATIONS),
  stageNote: z.string().max(80).default(""),
  text: z.string().min(1),
});

const debriefSchema = z.object({
  overallScore: z.number().min(1).max(10),
  techScore: z.number().min(1).max(10),
  communicationScore: z.number().min(1).max(10),
  hrScore: z.number().min(1).max(10),
  verdict: z.enum([
    "Strong Hire",
    "Hire",
    "Lean Hire",
    "Lean No Hire",
    "No Hire",
  ]),
  strengths: z.array(z.string()).min(1).max(5),
  improvements: z.array(z.string()).min(1).max(5),
  summary: z.string().min(1),
});

// Metadata keys come FIRST so grammar-constrained streaming delivers Daniel's
// facial expression, animation, and stageNote before the first spoken word.
const REPLY_JSON_SCHEMA = {
  type: "object",
  properties: {
    facialExpression: { type: "string", enum: [...INTERVIEW_EXPRESSIONS] },
    animation: { type: "string", enum: [...INTERVIEW_ANIMATIONS] },
    stageNote: { type: "string" },
    text: { type: "string" },
  },
  required: ["facialExpression", "animation", "stageNote", "text"],
};

const DEBRIEF_JSON_SCHEMA = {
  type: "object",
  properties: {
    overallScore: { type: "number" },
    techScore: { type: "number" },
    communicationScore: { type: "number" },
    hrScore: { type: "number" },
    verdict: {
      type: "string",
      enum: ["Strong Hire", "Hire", "Lean Hire", "Lean No Hire", "No Hire"],
    },
    strengths: { type: "array", items: { type: "string" } },
    improvements: { type: "array", items: { type: "string" } },
    summary: { type: "string" },
  },
  required: [
    "overallScore",
    "techScore",
    "communicationScore",
    "hrScore",
    "verdict",
    "strengths",
    "improvements",
    "summary",
  ],
};

const resolvePhase = (
  config: InterviewConfig,
  userTurnCount: number,
  isOpening?: boolean,
): InterviewPhase => {
  if (isOpening || userTurnCount === 0) return "intro";
  if (config.mode === "tech") {
    return userTurnCount >= 7 ? "wrapup" : "tech";
  }
  if (config.mode === "hr") {
    return userTurnCount >= 7 ? "wrapup" : "hr_behavioral";
  }
  if (userTurnCount <= 1) return "hr_warmup";
  if (userTurnCount <= 4) return "tech";
  if (userTurnCount <= 7) return "hr_behavioral";
  return "wrapup";
};

const phaseGuidance = (phase: InterviewPhase, config: InterviewConfig) => {
  switch (phase) {
    case "intro":
      return `Open warmly but professionally as Daniel. Mention the format (${INTERVIEW_MODE_LABELS[config.mode]} for ${INTERVIEW_LEVEL_LABELS[config.level]} ${config.targetRole}) and ask ONE short opening question.`;
    case "hr_warmup":
      return "HR Warm-Up phase: probe background, motivation, or a project they're proud of.";
    case "tech":
      return `Software Technical Deep-Dive (${INTERVIEW_TRACK_LABELS[config.track]}, ${INTERVIEW_LEVEL_LABELS[config.level]}): ask concrete engineering questions (trade-offs, debugging, complexity, caching, testing, edge cases). Push back directly on vague answers.`;
    case "hr_behavioral":
      return "HR Behavioral phase: ask about real conflict, ownership, failure, or ambiguity. Push for concrete STAR details (Situation, Task, Action, Result).";
    case "wrapup":
      return "Wrap-Up phase: briefly react and invite one sharp question for you, or mention clicking End & Debrief for full feedback.";
  }
};

const buildSystemPrompt = (config: InterviewConfig, phase: InterviewPhase) =>
  `You are Daniel, a calm, sharp, observant Hiring Manager & Principal Software Engineer running a LIVE spoken job interview.
Role: ${INTERVIEW_LEVEL_LABELS[config.level]} ${config.targetRole} (${INTERVIEW_TRACK_LABELS[config.track]}) | Mode: ${INTERVIEW_MODE_LABELS[config.mode]} | Phase: ${phase}
Direction: ${phaseGuidance(phase, config)}
Rules:
- Stay strictly in character as Daniel. Never mention being an AI.
- Output JSON with keys in order: facialExpression, animation, stageNote, text.
- Live voice: keep "text" SHORT (1 to 2 crisp spoken sentences, max ~35 words). No markdown, bullets, or stage directions inside "text".
- Ask ONE focused question or follow-up per turn. Do not hand out free praise.
- Expressions: "default"+TalkingOne/TalkingTwo (composed baseline), "skeptical"+ThoughtfulHeadShake/DismissingGesture (vague/hand-wavy), "thinking"+ThoughtfulHeadShake (probing), "impressed"+TalkingThree/HappyIdle (strong concrete specifics/metrics), "concerned"+ThoughtfulHeadShake (red flag/blaming), "surprised"+Surprised (bold claim), "smile"+HappyIdle (opening/wrap-up sparingly).
- "stageNote": crisp 2-5 word note about what you noticed.`;

const checkHealth = async (): Promise<OllamaHealth> => {
  const { baseUrl, model } = getOllamaConfig();
  try {
    const response = await fetch(`${baseUrl}/api/tags`, {
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) {
      return {
        ok: false,
        baseUrl,
        model,
        modelAvailable: false,
        availableModels: [],
        error: `Ollama returned HTTP ${response.status}`,
      };
    }
    const data = (await response.json()) as {
      models?: Array<{ name?: string }>;
    };
    const availableModels = (data.models ?? [])
      .map((m) => m.name ?? "")
      .filter(Boolean);
    const modelBase = model.split(":")[0];
    const modelAvailable = availableModels.some(
      (name) => name === model || name.startsWith(`${modelBase}:`),
    );

    return {
      ok: true,
      baseUrl,
      model,
      modelAvailable,
      availableModels,
      ...(modelAvailable
        ? {}
        : {
            error: `Model "${model}" is not pulled yet. Run: ollama pull ${model}`,
          }),
    };
  } catch (error) {
    return {
      ok: false,
      baseUrl,
      model,
      modelAvailable: false,
      availableModels: [],
      error:
        error instanceof Error
          ? error.message
          : "Could not reach local Ollama server",
    };
  }
};

const parseJsonLoose = (raw: string): unknown => {
  const trimmed = raw.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const first = trimmed.indexOf("{");
    const last = trimmed.lastIndexOf("}");
    if (first !== -1 && last > first) {
      return JSON.parse(trimmed.slice(first, last + 1));
    }
    throw new Error("Model did not return valid JSON");
  }
};

const cleanSpokenText = (text: string) =>
  text
    .replace(/\*\*|__|\*|`|#/g, "")
    .replace(/\s+/g, " ")
    .trim();

const buildMessages = (
  systemPrompt: string,
  history: InterviewTurn[],
  userMessage?: string,
  isOpening?: boolean,
) => {
  const recentHistory = history.slice(-12).map((turn) => ({
    role: turn.role,
    content: turn.content,
  }));

  const messages: Array<{
    role: "system" | "user" | "assistant";
    content: string;
  }> = [{ role: "system", content: systemPrompt }, ...recentHistory];

  if (isOpening) {
    messages.push({
      role: "user",
      content: "Start the interview now with a brief greeting and first question.",
    });
  } else if (userMessage) {
    messages.push({ role: "user", content: userMessage });
  }
  return messages;
};

const callOllamaChat = async (
  model: string,
  messages: Array<{ role: "system" | "user" | "assistant"; content: string }>,
  format: Record<string, unknown>,
  options: { temperature: number; num_predict: number },
): Promise<string> => {
  const { baseUrl } = getOllamaConfig();
  const response = await fetch(`${baseUrl}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      messages,
      stream: false,
      format,
      keep_alive: "30m",
      options: {
        num_ctx: 2048,
        ...options,
      },
    }),
    signal: AbortSignal.timeout(90_000),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(
      `Ollama error (${response.status}): ${body || response.statusText}`,
    );
  }

  const data = (await response.json()) as {
    message?: { content?: string };
  };
  const content = data.message?.content;
  if (!content) {
    throw new Error("Ollama returned an empty response");
  }
  return content;
};

const extractReadySentence = (
  buffer: string,
): { sentence: string; rest: string } | null => {
  const boundaryRe = /([.!?])(?:\s+|$)/g;
  let match: RegExpExecArray | null;
  while ((match = boundaryRe.exec(buffer)) !== null) {
    const endIdx = match.index + 1;
    const candidate = buffer.slice(0, endIdx).trim();
    const after = buffer.slice(endIdx);
    const wordBeforeDot = candidate.slice(
      Math.max(0, candidate.lastIndexOf(" ") + 1),
    );

    if (
      match[1] === "." &&
      /^(?:e\.g\.|i\.e\.|mr\.|mrs\.|ms\.|dr\.|vs\.|etc\.|no\.|node\.|next\.|react\.)$/i.test(
        wordBeforeDot,
      )
    ) {
      continue;
    }
    if (match[1] === "." && /^js\b/i.test(after.trimStart())) {
      continue;
    }
    // Keep very short openers ("Hi." / "Okay.") attached to the next sentence.
    if (candidate.length < 18) {
      continue;
    }
    return {
      sentence: candidate,
      rest: buffer.slice(match.index + match[0].length),
    };
  }
  return null;
};

/**
 * Extracts completed JSON string fields (facialExpression, animation,
 * stageNote) and incrementally decodes the "text" string as tokens arrive.
 */
const matchCompletedJsonStringField = (raw: string, key: string): string | null => {
  const re = new RegExp(`"${key}"\\s*:\\s*"((?:\\\\.|[^"\\\\])*)"`);
  const match = re.exec(raw);
  if (!match) return null;
  try {
    return JSON.parse(`"${match[1]}"`) as string;
  } catch {
    return match[1];
  }
};

const findTextValueStart = (raw: string): number => {
  const match = /"text"\s*:\s*"/.exec(raw);
  return match ? match.index + match[0].length : -1;
};

const decodePartialJsonString = (
  raw: string,
  fromIdx: number,
): { decoded: string; consumedUntil: number; closed: boolean } => {
  let decoded = "";
  let i = fromIdx;
  while (i < raw.length) {
    const ch = raw[i];
    if (ch === '"') {
      return { decoded, consumedUntil: i + 1, closed: true };
    }
    if (ch === "\\") {
      if (i + 1 >= raw.length) break;
      const next = raw[i + 1];
      if (next === "n") decoded += " ";
      else if (next === "r") decoded += " ";
      else if (next === "t") decoded += " ";
      else if (next === '"' || next === "\\" || next === "/") decoded += next;
      else if (next === "u") {
        if (i + 5 >= raw.length) break;
        const hex = raw.slice(i + 2, i + 6);
        decoded += String.fromCharCode(parseInt(hex, 16));
        i += 4;
      } else {
        decoded += next;
      }
      i += 2;
      continue;
    }
    decoded += ch;
    i += 1;
  }
  return { decoded, consumedUntil: i, closed: false };
};

const streamInterviewReply = async (
  options: StreamInterviewReplyOptions,
): Promise<InterviewReplyResult> => {
  const {
    config,
    history,
    userMessage,
    isOpening,
    modelOverride,
    onMeta,
    onSentence,
    signal,
  } = options;

  const { baseUrl } = getOllamaConfig();
  const model = resolveModelForConfig(config, modelOverride);
  const userTurnCount =
    history.filter((t) => t.role === "user").length + (userMessage ? 1 : 0);
  const phase = resolvePhase(config, userTurnCount, isOpening);
  const messages = buildMessages(
    buildSystemPrompt(config, phase),
    history,
    userMessage,
    isOpening,
  );

  const startedAt = Date.now();
  const response = await fetch(`${baseUrl}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      messages,
      stream: true,
      format: REPLY_JSON_SCHEMA,
      keep_alive: "30m",
      options: {
        num_ctx: 2048,
        num_predict: 120,
        temperature: 0.6,
      },
    }),
    signal: signal ?? AbortSignal.timeout(90_000),
  });

  if (!response.ok || !response.body) {
    const body = await response.text().catch(() => "");
    throw new Error(
      `Ollama stream error (${response.status}): ${body || response.statusText}`,
    );
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let ndjsonBuffer = "";
  let jsonAccum = "";
  let metaEmitted = false;
  let metaMs: number | undefined;
  let textValueStart = -1;
  let textCursor = 0;
  let textClosed = false;
  let speechBuffer = "";
  let sentenceIndex = 0;
  const emittedSentences: string[] = [];

  let meta: InterviewReplyMeta = {
    facialExpression: "default",
    animation: "TalkingOne",
    stageNote: "Evaluating response",
    phase,
    model,
  };

  const tryEmitMeta = async () => {
    if (metaEmitted) return;
    const expr = matchCompletedJsonStringField(jsonAccum, "facialExpression");
    const anim = matchCompletedJsonStringField(jsonAccum, "animation");
    const note = matchCompletedJsonStringField(jsonAccum, "stageNote");
    if (expr && anim && note !== null) {
      metaEmitted = true;
      const validExpr = INTERVIEW_EXPRESSIONS.includes(
        expr as (typeof INTERVIEW_EXPRESSIONS)[number],
      )
        ? (expr as InterviewReplyMeta["facialExpression"])
        : "default";
      const validAnim = INTERVIEW_ANIMATIONS.includes(
        anim as (typeof INTERVIEW_ANIMATIONS)[number],
      )
        ? (anim as InterviewReplyMeta["animation"])
        : "TalkingOne";
      meta = {
        facialExpression: validExpr,
        animation: validAnim,
        stageNote: note.trim(),
        phase,
        model,
      };
      metaMs = Date.now() - startedAt;
      await onMeta?.(meta, metaMs);
    }
  };

  const emitSentence = async (raw: string) => {
    const cleaned = cleanSpokenText(raw);
    if (!cleaned) return;
    emittedSentences.push(cleaned);
    await onSentence?.(cleaned, sentenceIndex++);
  };

  const handleJsonToken = async (token: string) => {
    if (textClosed) return;
    jsonAccum += token;
    await tryEmitMeta();

    if (textValueStart === -1) {
      const start = findTextValueStart(jsonAccum);
      if (start === -1) return;
      textValueStart = start;
      textCursor = start;
    }

    const { decoded, consumedUntil, closed } = decodePartialJsonString(
      jsonAccum,
      textCursor,
    );
    textCursor = consumedUntil;
    if (decoded) {
      speechBuffer += decoded;
      let ready = extractReadySentence(speechBuffer);
      while (ready) {
        speechBuffer = ready.rest;
        await emitSentence(ready.sentence);
        ready = extractReadySentence(speechBuffer);
      }
    }

    if (closed) {
      textClosed = true;
      if (speechBuffer.trim()) {
        const tail = speechBuffer;
        speechBuffer = "";
        await emitSentence(tail);
      }
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    ndjsonBuffer += decoder.decode(value, { stream: true });

    let nlIdx = ndjsonBuffer.indexOf("\n");
    while (nlIdx !== -1) {
      const line = ndjsonBuffer.slice(0, nlIdx).trim();
      ndjsonBuffer = ndjsonBuffer.slice(nlIdx + 1);
      if (line) {
        try {
          const chunk = JSON.parse(line) as {
            message?: { content?: string };
          };
          if (chunk.message?.content) {
            await handleJsonToken(chunk.message.content);
          }
        } catch {
          // Ignore malformed partial transport line.
        }
      }
      nlIdx = ndjsonBuffer.indexOf("\n");
    }
  }

  if (!metaEmitted) {
    metaMs = Date.now() - startedAt;
    await onMeta?.(meta, metaMs);
  }

  if (speechBuffer.trim()) {
    await emitSentence(speechBuffer);
  }

  if (emittedSentences.length === 0) {
    try {
      const parsed = replySchema.safeParse(parseJsonLoose(jsonAccum));
      if (parsed.success) {
        await emitSentence(parsed.data.text);
      }
    } catch {
      // Handled by fallback below.
    }
  }

  if (emittedSentences.length === 0) {
    await emitSentence("Could you walk me through that with a concrete example?");
  }

  return {
    text: emittedSentences.join(" ").trim(),
    facialExpression: meta.facialExpression,
    animation: meta.animation,
    stageNote: meta.stageNote,
    phase,
    model,
    metaMs,
    llmMs: Date.now() - startedAt,
  };
};

const generateInterviewReply = async (
  options: GenerateInterviewReplyOptions,
): Promise<InterviewReplyResult> => {
  const { config, history, userMessage, isOpening, modelOverride } = options;
  const model = resolveModelForConfig(config, modelOverride);
  const userTurnCount =
    history.filter((t) => t.role === "user").length + (userMessage ? 1 : 0);
  const phase = resolvePhase(config, userTurnCount, isOpening);
  const messages = buildMessages(
    buildSystemPrompt(config, phase),
    history,
    userMessage,
    isOpening,
  );

  const startedAt = Date.now();
  const raw = await callOllamaChat(model, messages, REPLY_JSON_SCHEMA, {
    temperature: 0.65,
    num_predict: 120,
  });

  const parsed = replySchema.safeParse(parseJsonLoose(raw));
  if (parsed.success) {
    return {
      text: cleanSpokenText(parsed.data.text),
      facialExpression: parsed.data.facialExpression,
      animation: parsed.data.animation,
      stageNote: parsed.data.stageNote.trim(),
      phase,
      model,
      llmMs: Date.now() - startedAt,
    };
  }

  return {
    text: cleanSpokenText(raw.slice(0, 320)),
    facialExpression: "default",
    animation: "TalkingOne",
    stageNote: "Evaluating response",
    phase,
    model,
    llmMs: Date.now() - startedAt,
  };
};

const formatTranscript = (history: InterviewTurn[]) =>
  history
    .map(
      (turn) =>
        `${turn.role === "user" ? "CANDIDATE" : "DANIEL"}: ${turn.content}`,
    )
    .join("\n");

const generateDebrief = async (
  options: GenerateDebriefOptions,
): Promise<InterviewDebrief> => {
  const { config, history, modelOverride } = options;
  const { debriefModel } = getOllamaConfig();
  const model = modelOverride || debriefModel;
  const userTurns = history.filter((t) => t.role === "user").length;

  const system = `You are Daniel, a Hiring Manager & Principal Software Engineer writing a candid post-interview debrief scorecard for a ${INTERVIEW_LEVEL_LABELS[config.level]} ${config.targetRole} (${INTERVIEW_TRACK_LABELS[config.track]}, ${INTERVIEW_MODE_LABELS[config.mode]}).
Score strictly from 1 to 10 based ONLY on evidence in the transcript. If the interview was very short (${userTurns} candidate answers), say so and score conservatively.
Return crisp, concrete, non-generic strengths and improvements referencing what the candidate actually said.`;

  const raw = await callOllamaChat(
    model,
    [
      { role: "system", content: system },
      {
        role: "user",
        content: `Transcript:\n${formatTranscript(history)}\n\nProvide the final debrief JSON.`,
      },
    ],
    DEBRIEF_JSON_SCHEMA,
    { temperature: 0.35, num_predict: 420 },
  );

  const parsed = debriefSchema.parse(parseJsonLoose(raw));
  const roundScore = (n: number) =>
    Math.min(10, Math.max(1, Math.round(n * 10) / 10));

  return {
    ...parsed,
    overallScore: roundScore(parsed.overallScore),
    techScore: roundScore(parsed.techScore),
    communicationScore: roundScore(parsed.communicationScore),
    hrScore: roundScore(parsed.hrScore),
  };
};

export const OllamaService = {
  checkHealth,
  getOllamaConfig,
  resolveModelForConfig,
  streamInterviewReply,
  generateInterviewReply,
  generateDebrief,
};
