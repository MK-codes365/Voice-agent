import {
  InterviewConfig,
  InterviewDebrief,
  InterviewPhase,
  InterviewTurn,
} from "@/constants/interviewer";
import { FacialExpression } from "@/constants/facial-expressions";
import { AvatarAnimationType } from "@/components/avatar/avatar-common";
import { Phoneme } from "@/service/phoneme-recognizer/phoneme-recognizer-common";

export type InterviewReplyApiRequest = {
  action: "start" | "reply";
  config: InterviewConfig;
  history: InterviewTurn[];
  message?: string;
};

export type InterviewReplyApiResponse = {
  text: string;
  facialExpression: FacialExpression;
  animation: AvatarAnimationType;
  stageNote: string;
  phase: InterviewPhase;
  audioBase64: string;
  mouthCues?: Phoneme;
  ttsError?: string;
};

export type InterviewDebriefApiRequest = {
  action: "debrief";
  config: InterviewConfig;
  history: InterviewTurn[];
};

export type InterviewDebriefApiResponse = {
  debrief: InterviewDebrief;
};

export type LocalStatusResponse = {
  ollama: {
    ok: boolean;
    baseUrl: string;
    model: string;
    modelAvailable: boolean;
    availableModels: string[];
    error?: string;
  };
  whisper: { model: string; ready: boolean };
  kokoro: { model: string; voice: string; ready: boolean };
  lipSync: { model: string; ready: boolean };
  optionalKeys: {
    decart: boolean;
    openai: boolean;
    elevenLabs: boolean;
  };
};
