"use client";

import { createContext } from "react";
import { FacialExpression } from "@/constants/facial-expressions";
import { Phoneme } from "@/service/phoneme-recognizer/phoneme-recognizer-common";
import { AvatarAnimationType } from "@/components/avatar";
import {
  DEFAULT_INTERVIEW_CONFIG,
  InterviewConfig,
  InterviewDebrief,
  InterviewPhase,
  InterviewTurn,
} from "@/constants/interviewer";
import { LocalStatusResponse } from "@/api/interview-api";
import { UIMessage } from "ai";

export type InterviewStatus = "setup" | "active" | "debriefing" | "ended";

type SpeechContextValue = {
  // Core avatar state (read by Avatar inside useFrame)
  facialExpression: FacialExpression;
  animation: AvatarAnimationType;
  previewExpression: (expression: FacialExpression | null) => void;
  activePreviewExpression: FacialExpression | null;
  phonemes: Phoneme | undefined;
  isSpeaking: boolean;
  isLoading: boolean;
  getCurrentTime: () => number;
  getAudioLevel: () => number;
  setAudioDelayMs: (delayMs: number) => void;
  stopSpeaking: () => void;

  // Daniel local open-source interviewer state
  interviewStatus: InterviewStatus;
  config: InterviewConfig;
  setConfig: (config: InterviewConfig) => void;
  phase: InterviewPhase;
  stageNote: string;
  turns: InterviewTurn[];
  debrief: InterviewDebrief | null;
  error: string | null;
  elapsedSeconds: number;
  localStatus: LocalStatusResponse | null;
  refreshLocalStatus: () => Promise<void>;

  // Interview actions
  startInterview: (withVoice: boolean) => Promise<void>;
  sendInterviewMessage: (text: string) => Promise<void>;
  endInterviewWithDebrief: () => Promise<void>;
  resetInterview: () => void;

  // Local open-source Whisper + VAD voice controls
  isMicActive: boolean;
  isUserSpeaking: boolean;
  isTranscribing: boolean;
  micLevel: number;
  voiceError: string | null;
  toggleMic: () => Promise<void>;
  sendVoiceNow: () => void;

  // Legacy fields kept compatible with existing components
  tts: (message: string) => Promise<void>;
  chatMessages: UIMessage[];
  startConversation: () => Promise<void>;
  stopConversation: () => Promise<void>;
  hasConversationStarted: boolean;
};

export const SpeechContext = createContext<SpeechContextValue>({
  facialExpression: "default",
  animation: "Idle",
  previewExpression: () => {},
  activePreviewExpression: null,
  phonemes: undefined,
  getCurrentTime: () => 0,
  getAudioLevel: () => 0,
  setAudioDelayMs: () => {},
  stopSpeaking: () => {},
  isSpeaking: false,
  isLoading: false,

  interviewStatus: "setup",
  config: DEFAULT_INTERVIEW_CONFIG,
  setConfig: () => {},
  phase: "intro",
  stageNote: "",
  turns: [],
  debrief: null,
  error: null,
  elapsedSeconds: 0,
  localStatus: null,
  refreshLocalStatus: async () => {},

  startInterview: async () => {},
  sendInterviewMessage: async () => {},
  endInterviewWithDebrief: async () => {},
  resetInterview: () => {},

  isMicActive: false,
  isUserSpeaking: false,
  isTranscribing: false,
  micLevel: 0,
  voiceError: null,
  toggleMic: async () => {},
  sendVoiceNow: () => {},

  tts: async () => {},
  chatMessages: [],
  startConversation: async () => {},
  stopConversation: async () => {},
  hasConversationStarted: false,
});
