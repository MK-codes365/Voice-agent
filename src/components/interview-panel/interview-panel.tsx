"use client";

import { FC, FormEvent, useEffect, useRef, useState } from "react";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Copy,
  Download,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  RefreshCw,
  Send,
  Sparkles,
  Square,
  VolumeX,
  XCircle,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useSpeech } from "@/providers/speech-provider";
import {
  EXPRESSION_LABELS,
  INTERVIEW_LEVEL_LABELS,
  INTERVIEW_MODE_LABELS,
  INTERVIEW_MODEL_PROFILE_LABELS,
  INTERVIEW_PHASE_LABELS,
  INTERVIEW_TRACK_LABELS,
  InterviewConfig,
  InterviewLevel,
  InterviewMode,
  InterviewModelProfile,
  InterviewPhase,
  InterviewTrack,
} from "@/constants/interviewer";
import { FacialExpression } from "@/constants/facial-expressions";
import { InterviewPanelProps } from "./interview-panel-common";
import { cn } from "@/utils/cn";

const formatTimer = (seconds: number) => {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
};

const scoreColor = (score: number) => {
  if (score >= 8) return "text-emerald-400";
  if (score >= 6) return "text-amber-300";
  return "text-rose-400";
};

const scoreBarColor = (score: number) => {
  if (score >= 8) return "bg-emerald-400";
  if (score >= 6) return "bg-amber-300";
  return "bg-rose-400";
};

const scoreStrokeColor = (score: number) => {
  if (score >= 8) return "#34d399";
  if (score >= 6) return "#fcd34d";
  return "#fb7185";
};

const verdictStyle = (verdict: string) => {
  if (verdict === "Strong Hire" || verdict === "Hire") {
    return "bg-emerald-500/20 text-emerald-300 border-emerald-500/40";
  }
  if (verdict === "Lean Hire") {
    return "bg-amber-500/20 text-amber-200 border-amber-500/40";
  }
  return "bg-rose-500/20 text-rose-300 border-rose-500/40";
};

const expressionChipStyle = (expr: FacialExpression) => {
  switch (expr) {
    case "impressed":
    case "smile":
      return "bg-emerald-500/15 text-emerald-300 border-emerald-500/30";
    case "skeptical":
      return "bg-amber-500/15 text-amber-200 border-amber-500/30";
    case "concerned":
    case "angry":
      return "bg-rose-500/15 text-rose-300 border-rose-500/30";
    case "thinking":
      return "bg-sky-500/15 text-sky-200 border-sky-500/30";
    case "surprised":
      return "bg-violet-500/15 text-violet-200 border-violet-500/30";
    default:
      return "bg-white/5 text-neutral-400 border-white/10";
  }
};

const ROLE_PRESETS: Array<{ label: string; patch: Partial<InterviewConfig> }> = [
  {
    label: "Full-Stack SWE",
    patch: {
      targetRole: "Full-Stack Software Engineer",
      mode: "combined",
      track: "fullstack",
      level: "mid",
    },
  },
  {
    label: "Backend API",
    patch: {
      targetRole: "Backend Engineer",
      mode: "tech",
      track: "backend",
      level: "mid",
    },
  },
  {
    label: "Frontend React",
    patch: {
      targetRole: "Frontend Engineer",
      mode: "tech",
      track: "frontend",
      level: "junior",
    },
  },
  {
    label: "Systems Design",
    patch: {
      targetRole: "Senior Systems Engineer",
      mode: "tech",
      track: "systems",
      level: "senior",
    },
  },
  {
    label: "HR Behavioral",
    patch: {
      targetRole: "Software Engineer",
      mode: "hr",
      track: "fullstack",
      level: "mid",
    },
  },
];

const QUICK_PROMPTS = [
  "Can you clarify the question?",
  "Give me a harder follow-up.",
  "Let's switch to an HR behavioral question.",
];

const getPhaseSequence = (mode: InterviewMode): InterviewPhase[] => {
  if (mode === "tech") return ["intro", "tech", "wrapup"];
  if (mode === "hr") return ["intro", "hr_behavioral", "wrapup"];
  return ["intro", "hr_warmup", "tech", "hr_behavioral", "wrapup"];
};

const ScoreRing: FC<{ score: number }> = (props) => {
  const { score } = props;
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(10, score));
  const dashOffset = circumference * (1 - clamped / 10);

  return (
    <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
      <svg className="h-24 w-24 -rotate-90" viewBox="0 0 84 84">
        <circle
          cx="42"
          cy="42"
          r={radius}
          fill="none"
          stroke="rgba(255,255,255,0.08)"
          strokeWidth="7"
        />
        <circle
          cx="42"
          cy="42"
          r={radius}
          fill="none"
          stroke={scoreStrokeColor(clamped)}
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="transition-all duration-700 ease-out"
        />
      </svg>
      <div className="absolute flex flex-col items-center">
        <span className={cn("text-2xl font-bold leading-none", scoreColor(clamped))}>
          {clamped}
        </span>
        <span className="text-[10px] text-neutral-500">/ 10</span>
      </div>
    </div>
  );
};

export const InterviewPanel: FC<InterviewPanelProps> = (props) => {
  const { onToggleMakeItReal, showMakeItReal } = props;
  const {
    interviewStatus,
    config,
    setConfig,
    phase,
    turns,
    debrief,
    error,
    voiceError,
    elapsedSeconds,
    localStatus,
    refreshLocalStatus,
    isLoading,
    isSpeaking,
    stopSpeaking,
    startInterview,
    sendInterviewMessage,
    endInterviewWithDebrief,
    resetInterview,
    isMicActive,
    isUserSpeaking,
    isTranscribing,
    micLevel,
    toggleMic,
    sendVoiceNow,
  } = useSpeech();

  const [draft, setDraft] = useState("");
  const [copied, setCopied] = useState(false);
  const [healthExpanded, setHealthExpanded] = useState(false);
  const [debriefTab, setDebriefTab] = useState<"scorecard" | "transcript">(
    "scorecard",
  );
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [turns, isLoading, isTranscribing]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft.trim() || isLoading) return;
    const text = draft;
    setDraft("");
    await sendInterviewMessage(text);
  };

  const buildReportText = () => {
    if (!debrief) return "";
    return [
      `Daniel Interview Debrief — ${INTERVIEW_LEVEL_LABELS[config.level]} ${config.targetRole} (${INTERVIEW_MODE_LABELS[config.mode]})`,
      `Verdict: ${debrief.verdict} | Overall: ${debrief.overallScore}/10 | Tech: ${debrief.techScore}/10 | Communication: ${debrief.communicationScore}/10 | HR: ${debrief.hrScore}/10`,
      "",
      `Summary: ${debrief.summary}`,
      "",
      "Strengths:",
      ...debrief.strengths.map((s) => `- ${s}`),
      "",
      "Improvements:",
      ...debrief.improvements.map((s) => `- ${s}`),
      "",
      "Transcript:",
      ...turns.map(
        (t) => `${t.role === "user" ? "Candidate" : "Daniel"}: ${t.content}`,
      ),
    ].join("\n");
  };

  const handleCopyDebrief = async () => {
    const report = buildReportText();
    if (!report) return;
    await navigator.clipboard.writeText(report);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadDebrief = () => {
    const report = buildReportText();
    if (!report) return;
    const blob = new Blob([report], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `daniel-interview-debrief-${Date.now()}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const ollamaReady = Boolean(
    localStatus?.ollama.ok && localStatus?.ollama.modelAvailable,
  );
  const activeError = error || voiceError;
  const phaseSequence = getPhaseSequence(config.mode);
  const currentPhaseIndex = Math.max(0, phaseSequence.indexOf(phase));

  return (
    <div className="flex h-full w-full flex-col border-l border-white/10 bg-neutral-950 text-neutral-100">
      {/* Header */}
      <div className="relative flex items-center justify-between border-b border-white/10 bg-gradient-to-r from-neutral-950 via-emerald-950/20 to-neutral-950 px-5 py-3.5">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-400/30 bg-emerald-500/15 text-sm font-bold text-emerald-300 shadow-inner">
            D
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-semibold tracking-tight text-white">
                Daniel
              </h1>
              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-emerald-300">
                100% Local
              </span>
            </div>
            <p className="text-[11px] text-neutral-400">
              Tech &amp; HR Avatar Interviewer · Zero API Keys
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {(interviewStatus === "active" ||
            interviewStatus === "debriefing") && (
            <>
              <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 font-mono text-xs text-neutral-200">
                {formatTimer(elapsedSeconds)}
              </span>
              {interviewStatus === "active" ? (
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={endInterviewWithDebrief}
                  className="h-8 text-xs font-medium transition hover:scale-[1.02] active:scale-95"
                >
                  <Square className="mr-1.5 h-3 w-3" />
                  End Interview
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={resetInterview}
                  className="h-8 border-white/15 bg-white/5 text-xs text-neutral-200 hover:bg-white/10"
                >
                  Exit
                </Button>
              )}
            </>
          )}

          {localStatus?.optionalKeys.decart && onToggleMakeItReal && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onToggleMakeItReal}
              className="h-8 border-white/15 bg-white/5 text-xs text-neutral-200 hover:bg-white/10"
            >
              <Sparkles className="mr-1.5 h-3.5 w-3.5" />
              {showMakeItReal ? "Interview" : "Make It Real"}
            </Button>
          )}
        </div>
      </div>

      {/* SETUP VIEW */}
      {interviewStatus === "setup" && (
        <div className="studio-scroll flex-1 space-y-5 overflow-y-auto px-5 py-5">
          {/* Quick-Start Presets */}
          <div className="space-y-2">
            <label className="text-[11px] font-medium uppercase tracking-wider text-neutral-400">
              Quick Presets
            </label>
            <div className="flex flex-wrap gap-1.5">
              {ROLE_PRESETS.map((preset) => {
                const isMatch =
                  config.targetRole === preset.patch.targetRole &&
                  config.mode === preset.patch.mode &&
                  config.track === preset.patch.track;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setConfig({ ...config, ...preset.patch })}
                    className={cn(
                      "rounded-full border px-3 py-1 text-[11px] font-medium transition-all hover:scale-[1.03] active:scale-95",
                      isMatch
                        ? "border-emerald-400/60 bg-emerald-500/20 text-emerald-200 shadow-sm shadow-emerald-500/20"
                        : "border-white/10 bg-white/[0.04] text-neutral-300 hover:border-white/25 hover:bg-white/[0.08]",
                    )}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-[11px] font-medium uppercase tracking-wider text-neutral-400">
              Target Role
            </label>
            <input
              type="text"
              value={config.targetRole}
              onChange={(e) =>
                setConfig({ ...config, targetRole: e.target.value })
              }
              placeholder="Software Engineer"
              className="w-full rounded-xl border border-white/15 bg-neutral-900/90 px-3.5 py-2.5 text-sm text-white outline-none transition focus:border-emerald-400/60 focus:ring-2 focus:ring-emerald-500/20"
            />
          </div>

          <div className="space-y-2">
            <label className="text-[11px] font-medium uppercase tracking-wider text-neutral-400">
              Interview Mode
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(Object.keys(INTERVIEW_MODE_LABELS) as InterviewMode[]).map(
                (mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setConfig({ ...config, mode })}
                    className={cn(
                      "rounded-xl border px-2.5 py-2.5 text-xs font-medium transition-all hover:-translate-y-0.5 active:translate-y-0",
                      config.mode === mode
                        ? "border-emerald-400/60 bg-emerald-500/15 text-emerald-100 shadow-md shadow-emerald-500/10"
                        : "border-white/10 bg-white/[0.03] text-neutral-300 hover:border-white/25 hover:bg-white/[0.07]",
                    )}
                  >
                    {INTERVIEW_MODE_LABELS[mode]}
                  </button>
                ),
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="text-[11px] font-medium uppercase tracking-wider text-neutral-400">
                Seniority
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {(Object.keys(INTERVIEW_LEVEL_LABELS) as InterviewLevel[]).map(
                  (level) => (
                    <button
                      key={level}
                      type="button"
                      onClick={() => setConfig({ ...config, level })}
                      className={cn(
                        "rounded-lg border px-2 py-2 text-xs font-medium transition-all hover:-translate-y-0.5 active:translate-y-0",
                        config.level === level
                          ? "border-emerald-400/60 bg-emerald-500/15 text-emerald-100"
                          : "border-white/10 bg-white/[0.03] text-neutral-300 hover:border-white/25 hover:bg-white/[0.07]",
                      )}
                    >
                      {INTERVIEW_LEVEL_LABELS[level]}
                    </button>
                  ),
                )}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-[11px] font-medium uppercase tracking-wider text-neutral-400">
                Technical Track
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {(Object.keys(INTERVIEW_TRACK_LABELS) as InterviewTrack[]).map(
                  (track) => (
                    <button
                      key={track}
                      type="button"
                      onClick={() => setConfig({ ...config, track })}
                      className={cn(
                        "rounded-lg border px-2 py-2 text-xs font-medium transition-all hover:-translate-y-0.5 active:translate-y-0",
                        config.track === track
                          ? "border-emerald-400/60 bg-emerald-500/15 text-emerald-100"
                          : "border-white/10 bg-white/[0.03] text-neutral-300 hover:border-white/25 hover:bg-white/[0.07]",
                      )}
                    >
                      {INTERVIEW_TRACK_LABELS[track]}
                    </button>
                  ),
                )}
              </div>
            </div>
          </div>

          {/* Model Speed Profile */}
          <div className="space-y-2">
            <label className="text-[11px] font-medium uppercase tracking-wider text-neutral-400">
              AI Speed Profile
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(
                Object.keys(
                  INTERVIEW_MODEL_PROFILE_LABELS,
                ) as InterviewModelProfile[]
              ).map((profile) => {
                const info = INTERVIEW_MODEL_PROFILE_LABELS[profile];
                const isSelected =
                  (config.modelProfile ?? "balanced") === profile;
                const estLatency = profile === "fast" ? "~1.2s" : "~1.4s";
                return (
                  <button
                    key={profile}
                    type="button"
                    onClick={() =>
                      setConfig({ ...config, modelProfile: profile })
                    }
                    className={cn(
                      "rounded-xl border px-3 py-2.5 text-left transition-all hover:-translate-y-0.5 active:translate-y-0",
                      isSelected
                        ? "border-emerald-400/60 bg-emerald-500/15 text-emerald-100 shadow-md shadow-emerald-500/10"
                        : "border-white/10 bg-white/[0.03] text-neutral-300 hover:border-white/25 hover:bg-white/[0.07]",
                    )}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="flex items-center gap-1 text-xs font-semibold">
                        {profile === "fast" && (
                          <Zap className="h-3 w-3 text-amber-300" />
                        )}
                        {info.label}
                      </span>
                      <span className="rounded bg-black/40 px-1.5 py-0.5 font-mono text-[9px] text-emerald-300">
                        {estLatency}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[10px] text-neutral-400">
                      {info.hint} · {info.model}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Collapsible Local Stack Status */}
          <div className="rounded-xl border border-white/10 bg-neutral-900/60 overflow-hidden">
            <button
              type="button"
              onClick={() => setHealthExpanded((v) => !v)}
              className="flex w-full items-center justify-between px-3.5 py-2.5 text-left transition hover:bg-white/[0.03]"
            >
              <div className="flex items-center gap-2 text-xs">
                {ollamaReady ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <XCircle className="h-3.5 w-3.5 text-amber-400" />
                )}
                <span className="font-medium text-neutral-200">
                  {ollamaReady
                    ? "All local models ready"
                    : "Checking local Ollama..."}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span
                  onClick={(e) => {
                    e.stopPropagation();
                    void refreshLocalStatus();
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.stopPropagation();
                      void refreshLocalStatus();
                    }
                  }}
                  className="rounded p-1 text-neutral-400 hover:bg-white/10 hover:text-white"
                  title="Refresh model status"
                >
                  <RefreshCw className="h-3 w-3" />
                </span>
                <ChevronDown
                  className={cn(
                    "h-3.5 w-3.5 text-neutral-400 transition-transform",
                    healthExpanded && "rotate-180",
                  )}
                />
              </div>
            </button>

            {healthExpanded && (
              <div className="animate-msg-in grid grid-cols-2 gap-1.5 border-t border-white/10 px-3.5 py-2.5 text-[11px]">
                <div className="flex items-center gap-1.5 text-neutral-300">
                  {ollamaReady ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  ) : (
                    <XCircle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                  )}
                  <span className="truncate">
                    LLM: {localStatus?.ollama.model ?? "qwen2.5:3b"}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-neutral-300">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <span className="truncate">STT: whisper-base.en</span>
                </div>
                <div className="flex items-center gap-1.5 text-neutral-300">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <span className="truncate">
                    TTS: Kokoro ({localStatus?.kokoro.voice ?? "bm_daniel"})
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-neutral-300">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <span className="truncate">Lip Sync: wav2vec2 q8</span>
                </div>
              </div>
            )}
            {localStatus && !ollamaReady && (
              <p className="border-t border-amber-500/20 bg-amber-500/10 px-3.5 py-2 text-[11px] text-amber-200">
                {localStatus.ollama.error ||
                  "Start Ollama and pull qwen2.5:3b to begin."}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2 pt-1">
            <Button
              type="button"
              onClick={() => startInterview(true)}
              className="h-11 w-full bg-gradient-to-r from-emerald-500 via-emerald-400 to-teal-400 font-semibold text-neutral-950 shadow-lg shadow-emerald-500/20 transition-all hover:scale-[1.01] hover:brightness-110 active:scale-[0.99]"
              disabled={!ollamaReady && Boolean(localStatus)}
            >
              <Mic className="mr-2 h-4 w-4" />
              Start Live Voice Interview
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => startInterview(false)}
              className="h-9 w-full border-white/15 bg-white/[0.03] text-xs text-neutral-200 transition hover:bg-white/10"
              disabled={!ollamaReady && Boolean(localStatus)}
            >
              <MessageSquare className="mr-2 h-3.5 w-3.5" />
              Start with Typed Answers (Daniel still speaks)
            </Button>
          </div>
        </div>
      )}

      {/* ACTIVE INTERVIEW VIEW */}
      {(interviewStatus === "active" || interviewStatus === "debriefing") && (
        <>
          {/* Interactive Phase Progress Stepper */}
          <div className="border-b border-white/10 bg-white/[0.02] px-4 py-2.5">
            <div className="flex items-center justify-between gap-1">
              {phaseSequence.map((step, idx) => {
                const isDone = idx < currentPhaseIndex;
                const isCurrent = idx === currentPhaseIndex;
                return (
                  <div
                    key={step}
                    className="flex flex-1 items-center gap-1.5 min-w-0"
                  >
                    <div
                      className={cn(
                        "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] font-semibold transition-all",
                        isDone
                          ? "border-emerald-400 bg-emerald-500/25 text-emerald-300"
                          : isCurrent
                            ? "border-emerald-400 bg-emerald-500 text-neutral-950 shadow-sm shadow-emerald-400/50"
                            : "border-white/15 bg-white/5 text-neutral-500",
                      )}
                    >
                      {isDone ? <Check className="h-3 w-3" /> : idx + 1}
                    </div>
                    <span
                      className={cn(
                        "truncate text-[10px] font-medium",
                        isCurrent
                          ? "text-emerald-200"
                          : isDone
                            ? "text-neutral-300"
                            : "text-neutral-500",
                      )}
                    >
                      {INTERVIEW_PHASE_LABELS[step].replace(" Deep-Dive", "")}
                    </span>
                    {idx < phaseSequence.length - 1 && (
                      <div
                        className={cn(
                          "h-[1.5px] flex-1 rounded-full transition-colors",
                          isDone ? "bg-emerald-400/60" : "bg-white/10",
                        )}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="studio-scroll flex-1 space-y-3 overflow-y-auto px-5 py-4">
            {turns.length === 0 && isLoading && (
              <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
                <div className="flex gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-dot-bounce" />
                  <span
                    className="h-2 w-2 rounded-full bg-emerald-400 animate-dot-bounce"
                    style={{ animationDelay: "150ms" }}
                  />
                  <span
                    className="h-2 w-2 rounded-full bg-emerald-400 animate-dot-bounce"
                    style={{ animationDelay: "300ms" }}
                  />
                </div>
                <p className="text-xs text-neutral-400">
                  Daniel is stepping into the interview room...
                </p>
              </div>
            )}

            {turns.map((turn, idx) => {
              const isUser = turn.role === "user";
              return (
                <div
                  key={idx}
                  className={cn(
                    "animate-msg-in flex flex-col gap-1",
                    isUser ? "items-end" : "items-start",
                  )}
                >
                  <div className="flex items-center gap-1.5 px-1">
                    <span className="text-[10px] font-medium uppercase tracking-wider text-neutral-500">
                      {isUser ? "You" : "Daniel"}
                    </span>
                    {!isUser && turn.facialExpression && (
                      <span
                        className={cn(
                          "rounded-full border px-1.5 py-0.5 text-[9px] font-semibold",
                          expressionChipStyle(turn.facialExpression),
                        )}
                      >
                        {EXPRESSION_LABELS[turn.facialExpression]}
                      </span>
                    )}
                    {!isUser && turn.stageNote && (
                      <span className="text-[10px] text-neutral-400">
                        · {turn.stageNote}
                      </span>
                    )}
                  </div>
                  <div
                    className={cn(
                      "max-w-[90%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed shadow-sm",
                      isUser
                        ? "rounded-br-sm border border-emerald-500/30 bg-emerald-500/20 text-emerald-50"
                        : "rounded-bl-sm border border-white/10 bg-white/[0.06] text-neutral-100",
                    )}
                  >
                    {turn.content}
                  </div>
                </div>
              );
            })}

            {isTranscribing && (
              <div className="animate-msg-in flex items-center justify-end gap-2 text-xs text-sky-300">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Transcribing locally with Whisper...
              </div>
            )}

            {isLoading && turns.length > 0 && (
              <div className="animate-msg-in flex items-center gap-2.5 rounded-2xl border border-white/10 bg-white/[0.04] px-3.5 py-2 w-fit">
                <div className="flex gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-dot-bounce" />
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-dot-bounce"
                    style={{ animationDelay: "140ms" }}
                  />
                  <span
                    className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-dot-bounce"
                    style={{ animationDelay: "280ms" }}
                  />
                </div>
                <span className="text-xs text-neutral-400">
                  {interviewStatus === "debriefing"
                    ? "Writing your scorecard..."
                    : "Daniel is responding..."}
                </span>
              </div>
            )}

            {activeError && (
              <div className="animate-msg-in rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                {activeError}
              </div>
            )}

            <div ref={scrollEndRef} />
          </div>

          {/* Voice + Text Controls */}
          <div className="space-y-2.5 border-t border-white/10 bg-neutral-900/80 p-4 backdrop-blur-md">
            {/* Quick Interactive Follow-Up Chips */}
            {interviewStatus === "active" && !draft.trim() && !isLoading && (
              <div className="flex flex-wrap gap-1.5">
                {QUICK_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendInterviewMessage(prompt)}
                    className="rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[10px] text-neutral-300 transition hover:border-emerald-400/40 hover:bg-emerald-500/10 hover:text-emerald-200 active:scale-95"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="relative">
                  {isUserSpeaking && (
                    <span className="animate-ring-pulse pointer-events-none absolute inset-0 rounded-md bg-emerald-400/60" />
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant={isMicActive ? "default" : "outline"}
                    onClick={toggleMic}
                    disabled={interviewStatus === "debriefing"}
                    className={cn(
                      "relative h-8 text-xs transition hover:scale-[1.02] active:scale-95",
                      isMicActive
                        ? isUserSpeaking
                          ? "bg-emerald-500 text-neutral-950 hover:bg-emerald-400"
                          : "bg-white/15 text-white hover:bg-white/20"
                        : "border-white/15 bg-white/5 text-neutral-200 hover:bg-white/10",
                    )}
                  >
                    {isMicActive ? (
                      <Mic className="mr-1.5 h-3.5 w-3.5" />
                    ) : (
                      <MicOff className="mr-1.5 h-3.5 w-3.5" />
                    )}
                    {isMicActive
                      ? isUserSpeaking
                        ? "Hearing you..."
                        : "Mic Live"
                      : "Enable Mic"}
                  </Button>
                </div>

                {isMicActive && (
                  <div className="h-2 w-20 overflow-hidden rounded-full bg-white/10">
                    <div
                      className={cn(
                        "h-full transition-all duration-75",
                        isUserSpeaking ? "bg-emerald-400" : "bg-sky-400/70",
                      )}
                      style={{ width: `${Math.round(micLevel * 100)}%` }}
                    />
                  </div>
                )}

                {isUserSpeaking && (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={sendVoiceNow}
                    className="h-7 px-2.5 text-[11px]"
                  >
                    Send Now
                  </Button>
                )}
              </div>

              <div className="flex items-center gap-1.5">
                {isSpeaking && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={stopSpeaking}
                    className="h-7 px-2 text-[11px] text-amber-300 hover:bg-white/5 hover:text-amber-200"
                  >
                    <VolumeX className="mr-1 h-3.5 w-3.5" />
                    Interrupt
                  </Button>
                )}

                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  onClick={
                    interviewStatus === "debriefing"
                      ? resetInterview
                      : endInterviewWithDebrief
                  }
                  className="h-7 px-2.5 text-[11px] font-medium transition hover:scale-[1.02] active:scale-95"
                >
                  <Square className="mr-1 h-2.5 w-2.5" />
                  {interviewStatus === "debriefing" ? "Exit" : "End Interview"}
                </Button>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="relative flex gap-2">
              <Textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    e.currentTarget.form?.requestSubmit();
                  }
                }}
                placeholder="Speak into your mic (Space) or type an answer..."
                disabled={isLoading || interviewStatus === "debriefing"}
                className="min-h-[44px] max-h-24 resize-none rounded-xl border-white/15 bg-neutral-950 text-sm text-white placeholder:text-neutral-500 focus-visible:ring-emerald-500/40"
              />
              <Button
                type="submit"
                size="icon"
                disabled={
                  !draft.trim() || isLoading || interviewStatus === "debriefing"
                }
                className="h-11 w-11 shrink-0 rounded-xl bg-emerald-500 text-neutral-950 transition hover:scale-105 hover:bg-emerald-400 active:scale-95"
              >
                <Send className="h-4 w-4" />
              </Button>
            </form>
          </div>
        </>
      )}

      {/* DEBRIEF VIEW */}
      {interviewStatus === "ended" && debrief && (
        <div className="studio-scroll flex-1 space-y-5 overflow-y-auto px-5 py-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-white">
                Interview Debrief
              </h2>
              <p className="text-xs text-neutral-400">
                {INTERVIEW_LEVEL_LABELS[config.level]} {config.targetRole} ·{" "}
                {INTERVIEW_MODE_LABELS[config.mode]} ·{" "}
                {formatTimer(elapsedSeconds)}
              </p>
            </div>
            <span
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-semibold",
                verdictStyle(debrief.verdict),
              )}
            >
              {debrief.verdict}
            </span>
          </div>

          {/* Interactive Tabs */}
          <div className="grid grid-cols-2 rounded-xl border border-white/10 bg-white/[0.03] p-1">
            {(["scorecard", "transcript"] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setDebriefTab(tab)}
                className={cn(
                  "rounded-lg py-1.5 text-xs font-medium capitalize transition",
                  debriefTab === tab
                    ? "bg-emerald-500/20 text-emerald-200 border border-emerald-500/30"
                    : "text-neutral-400 hover:text-neutral-200",
                )}
              >
                {tab === "scorecard"
                  ? "Scorecard"
                  : `Transcript (${turns.length})`}
              </button>
            ))}
          </div>

          {debriefTab === "scorecard" ? (
            <div className="animate-msg-in space-y-4">
              {/* Overall Gauge + Breakdown Bars */}
              <div className="flex items-center gap-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <ScoreRing score={debrief.overallScore} />
                <div className="flex-1 space-y-2.5">
                  {[
                    { label: "Technical Depth", value: debrief.techScore },
                    { label: "Communication", value: debrief.communicationScore },
                    { label: "HR & Ownership", value: debrief.hrScore },
                  ].map((item) => (
                    <div key={item.label} className="space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-neutral-300">{item.label}</span>
                        <span
                          className={cn(
                            "font-mono font-semibold",
                            scoreColor(item.value),
                          )}
                        >
                          {item.value}/10
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                        <div
                          className={cn(
                            "h-full rounded-full transition-all duration-700 ease-out",
                            scoreBarColor(item.value),
                          )}
                          style={{
                            width: `${Math.min(100, Math.max(0, item.value * 10))}%`,
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-neutral-400">
                  Daniel&apos;s Summary
                </p>
                <p className="text-sm leading-relaxed text-neutral-200">
                  {debrief.summary}
                </p>
              </div>

              <div className="space-y-2">
                <p className="text-[11px] font-medium uppercase tracking-wider text-emerald-400">
                  What worked well
                </p>
                <ul className="space-y-1.5">
                  {debrief.strengths.map((item, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.06] px-3 py-2 text-xs text-neutral-200"
                    >
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-2">
                <p className="text-[11px] font-medium uppercase tracking-wider text-amber-300">
                  What to sharpen next
                </p>
                <ul className="space-y-1.5">
                  {debrief.improvements.map((item, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2 rounded-xl border border-amber-500/20 bg-amber-500/[0.06] px-3 py-2 text-xs text-neutral-200"
                    >
                      <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          ) : (
            <div className="animate-msg-in space-y-2.5">
              {turns.map((turn, idx) => (
                <div
                  key={idx}
                  className={cn(
                    "rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed",
                    turn.role === "user"
                      ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-50"
                      : "border-white/10 bg-white/[0.04] text-neutral-200",
                  )}
                >
                  <div className="mb-1 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
                    <span>{turn.role === "user" ? "You" : "Daniel"}</span>
                    {turn.role === "assistant" && turn.facialExpression && (
                      <span
                        className={cn(
                          "rounded-full border px-1.5 py-0.5 text-[9px]",
                          expressionChipStyle(turn.facialExpression),
                        )}
                      >
                        {EXPRESSION_LABELS[turn.facialExpression]}
                      </span>
                    )}
                  </div>
                  {turn.content}
                </div>
              ))}
            </div>
          )}

          <div className="flex gap-2 pt-2">
            <Button
              type="button"
              onClick={resetInterview}
              className="flex-1 bg-gradient-to-r from-emerald-500 to-teal-400 font-semibold text-neutral-950 transition hover:brightness-110"
            >
              Start New Interview
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={handleCopyDebrief}
              className="border-white/15 bg-white/5 text-neutral-200 hover:bg-white/10"
              title="Copy debrief to clipboard"
            >
              {copied ? (
                <ClipboardCheck className="mr-1.5 h-4 w-4 text-emerald-400" />
              ) : (
                <Copy className="mr-1.5 h-4 w-4" />
              )}
              {copied ? "Copied" : "Copy"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={handleDownloadDebrief}
              className="border-white/15 bg-white/5 text-neutral-200 hover:bg-white/10"
              title="Download debrief (.txt)"
            >
              <Download className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};
