import { FacialExpression } from "@/constants/facial-expressions";
import { AvatarAnimationType } from "@/components/avatar/avatar-common";

export type InterviewMode = "combined" | "tech" | "hr";
export type InterviewLevel = "intern" | "junior" | "mid" | "senior";
export type InterviewTrack = "fullstack" | "backend" | "frontend" | "systems";
export type InterviewModelProfile = "fast" | "balanced";
export type InterviewPhase =
  | "intro"
  | "hr_warmup"
  | "tech"
  | "hr_behavioral"
  | "wrapup";

export type InterviewConfig = {
  mode: InterviewMode;
  level: InterviewLevel;
  track: InterviewTrack;
  targetRole: string;
  modelProfile?: InterviewModelProfile;
};

export type InterviewTurn = {
  role: "user" | "assistant";
  content: string;
  facialExpression?: FacialExpression;
  animation?: AvatarAnimationType;
  stageNote?: string;
  phase?: InterviewPhase;
};

export type InterviewDebrief = {
  overallScore: number;
  techScore: number;
  communicationScore: number;
  hrScore: number;
  verdict:
    | "Strong Hire"
    | "Hire"
    | "Lean Hire"
    | "Lean No Hire"
    | "No Hire";
  strengths: string[];
  improvements: string[];
  summary: string;
};

export const INTERVIEW_EXPRESSIONS = [
  "default",
  "thinking",
  "skeptical",
  "impressed",
  "concerned",
  "surprised",
  "smile",
  "sad",
  "angry",
] as const satisfies readonly FacialExpression[];

export const INTERVIEW_ANIMATIONS = [
  "Idle",
  "TalkingOne",
  "TalkingTwo",
  "TalkingThree",
  "HappyIdle",
  "SadIdle",
  "Defeated",
  "Angry",
  "Surprised",
  "DismissingGesture",
  "ThoughtfulHeadShake",
] as const satisfies readonly AvatarAnimationType[];

export const DEFAULT_INTERVIEW_CONFIG: InterviewConfig = {
  mode: "combined",
  level: "mid",
  track: "fullstack",
  targetRole: "Software Engineer",
  modelProfile: "balanced",
};

export const INTERVIEW_MODEL_PROFILE_LABELS: Record<
  InterviewModelProfile,
  { label: string; model: string; hint: string }
> = {
  fast: {
    label: "Fast (1.5B)",
    model: "qwen2.5:1.5b",
    hint: "Snappiest replies",
  },
  balanced: {
    label: "Balanced (3B)",
    model: "qwen2.5:3b",
    hint: "Sharper follow-ups",
  },
};

export const INTERVIEW_MODE_LABELS: Record<InterviewMode, string> = {
  combined: "Combined (HR + Tech)",
  tech: "Software Tech",
  hr: "HR / Behavioral",
};

export const INTERVIEW_LEVEL_LABELS: Record<InterviewLevel, string> = {
  intern: "Intern",
  junior: "Junior",
  mid: "Mid-Level",
  senior: "Senior",
};

export const INTERVIEW_TRACK_LABELS: Record<InterviewTrack, string> = {
  fullstack: "Full-Stack",
  backend: "Backend",
  frontend: "Frontend",
  systems: "Systems / Infra",
};

export const INTERVIEW_PHASE_LABELS: Record<InterviewPhase, string> = {
  intro: "Introduction",
  hr_warmup: "HR Warm-Up",
  tech: "Technical Deep-Dive",
  hr_behavioral: "HR Behavioral",
  wrapup: "Wrap-Up",
};

export const EXPRESSION_LABELS: Record<FacialExpression, string> = {
  default: "Neutral",
  thinking: "Evaluating",
  skeptical: "Skeptical",
  impressed: "Impressed",
  concerned: "Concerned",
  surprised: "Surprised",
  smile: "Warm",
  sad: "Disappointed",
  angry: "Unimpressed",
  funnyFace: "Playful",
  crazy: "Intense",
};
