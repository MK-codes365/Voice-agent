import {
  InterviewConfig,
  InterviewDebrief,
  InterviewPhase,
  InterviewTurn,
} from "@/constants/interviewer";
import { FacialExpression } from "@/constants/facial-expressions";
import { AvatarAnimationType } from "@/components/avatar/avatar-common";

export type OllamaHealth = {
  ok: boolean;
  baseUrl: string;
  model: string;
  modelAvailable: boolean;
  availableModels: string[];
  error?: string;
};

export type GenerateInterviewReplyOptions = {
  config: InterviewConfig;
  history: InterviewTurn[];
  userMessage?: string;
  isOpening?: boolean;
  modelOverride?: string;
};

export type InterviewReplyMeta = {
  facialExpression: FacialExpression;
  animation: AvatarAnimationType;
  stageNote: string;
  phase: InterviewPhase;
  model: string;
};

export type StreamInterviewReplyOptions = GenerateInterviewReplyOptions & {
  onMeta?: (meta: InterviewReplyMeta, metaMs: number) => void | Promise<void>;
  onSentence?: (sentence: string, index: number) => void | Promise<void>;
  signal?: AbortSignal;
};

export type InterviewReplyResult = {
  text: string;
  facialExpression: FacialExpression;
  animation: AvatarAnimationType;
  stageNote: string;
  phase: InterviewPhase;
  model: string;
  metaMs?: number;
  llmMs?: number;
};

export type GenerateDebriefOptions = {
  config: InterviewConfig;
  history: InterviewTurn[];
  modelOverride?: string;
};

export type InterviewDebriefResult = InterviewDebrief;
