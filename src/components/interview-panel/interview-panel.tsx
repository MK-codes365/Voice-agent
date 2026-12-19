"use client";

import { FC, FormEvent, useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  ClipboardCheck,
  Copy,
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
  InterviewLevel,
  InterviewMode,
  InterviewModelProfile,
  InterviewTrack,
} from "@/constants/interviewer";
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

const verdictStyle = (verdict: string) => {
  if (verdict === "Strong Hire" || verdict === "Hire") {
    return "bg-emerald-500/20 text-emerald-300 border-emerald-500/40";
  }
  if (verdict === "Lean Hire") {
    return "bg-amber-500/20 text-amber-200 border-amber-500/40";
  }
  return "bg-rose-500/20 text-rose-300 border-rose-500/40";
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

  const handleCopyDebrief = async () => {
    if (!debrief) return;
    const lines = [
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
    ];
    await navigator.clipboard.writeText(lines.join("\n"));
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const ollamaReady = Boolean(
    localStatus?.ollama.ok && localStatus?.ollama.modelAvailable,
  );
  const activeError = error || voiceError;

  return (
    <div className="flex h-full w-full flex-col bg-neutral-950 text-neutral-100 border-l border-white/10">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
        <div>
          <h1 className="text-base font-semibold tracking-tight text-white">
            Daniel
          </h1>
          <p className="text-xs text-neutral-400">
            Software Tech &amp; HR Interviewer · 100% Open-Source Local
          </p>
        </div>

        <div className="flex items-center gap-2">
          {(interviewStatus === "active" ||
            interviewStatus === "debriefing") && (
            <>
              <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-xs font-mono text-neutral-200">
                {formatTimer(elapsedSeconds)}
              </span>
              {interviewStatus === "active" ? (
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={endInterviewWithDebrief}
                  className="h-8 text-xs font-medium"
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
              {showMakeItReal ? "Interview Panel" : "Make It Real"}
            </Button>
          )}
        </div>
      </div>

      {/* SETUP VIEW */}
      {interviewStatus === "setup" && (
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4 space-y-2">
            <p className="text-sm font-medium text-white">
              Live face-to-face mock interview
            </p>
            <p className="text-xs leading-relaxed text-neutral-400">
              Daniel listens via local Whisper, reasons with Ollama, speaks with
              Kokoro-82M, and lip-syncs with wav2vec2 — reacting live with neutral,
              skeptical, thinking, concerned, or impressed expressions so you can
              practice reading the room under real pressure.
            </p>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-medium uppercase tracking-wider text-neutral-400">
              Target Role
            </label>
            <input
              type="text"
              value={config.targetRole}
              onChange={(e) =>
                setConfig({ ...config, targetRole: e.target.value })
              }
              placeholder="Software Engineer"
              className="w-full rounded-lg border border-white/15 bg-neutral-900 px-3 py-2 text-sm text-white outline-none focus:border-white/40"
            />
          </div>

          <div className="space-y-2">
            <label className="text-xs font-medium uppercase tracking-wider text-neutral-400">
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
                      "rounded-lg border px-2.5 py-2 text-xs font-medium transition",
                      config.mode === mode
                        ? "border-emerald-400/60 bg-emerald-500/15 text-emerald-200"
                        : "border-white/10 bg-white/[0.03] text-neutral-300 hover:bg-white/[0.07]",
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
              <label className="text-xs font-medium uppercase tracking-wider text-neutral-400">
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
                        "rounded-lg border px-2 py-1.5 text-xs transition",
                        config.level === level
                          ? "border-emerald-400/60 bg-emerald-500/15 text-emerald-200"
                          : "border-white/10 bg-white/[0.03] text-neutral-300 hover:bg-white/[0.07]",
                      )}
                    >
                      {INTERVIEW_LEVEL_LABELS[level]}
                    </button>
                  ),
                )}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-medium uppercase tracking-wider text-neutral-400">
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
                        "rounded-lg border px-2 py-1.5 text-xs transition",
                        config.track === track
                          ? "border-emerald-400/60 bg-emerald-500/15 text-emerald-200"
                          : "border-white/10 bg-white/[0.03] text-neutral-300 hover:bg-white/[0.07]",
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
            <label className="text-xs font-medium uppercase tracking-wider text-neutral-400">
              Model Speed Profile
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(
                Object.keys(
                  INTERVIEW_MODEL_PROFILE_LABELS,
                ) as InterviewModelProfile[]
              ).map((profile) => {
                const info = INTERVIEW_MODEL_PROFILE_LABELS[profile];
                const isSelected = (config.modelProfile ?? "balanced") === profile;
                return (
                  <button
                    key={profile}
                    type="button"
                    onClick={() =>
                      setConfig({ ...config, modelProfile: profile })
                    }
                    className={cn(
                      "rounded-lg border px-3 py-2 text-left transition",
                      isSelected
                        ? "border-emerald-400/60 bg-emerald-500/15 text-emerald-100"
                        : "border-white/10 bg-white/[0.03] text-neutral-300 hover:bg-white/[0.07]",
                    )}
                  >
                    <div className="text-xs font-medium">{info.label}</div>
                    <div className="text-[10px] text-neutral-400">
                      {info.hint} · {info.model}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Local Stack Health */}
          <div className="rounded-xl border border-white/10 bg-neutral-900/70 p-3.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-neutral-300">
                Local Open-Source Stack (Zero API Keys)
              </span>
              <button
                type="button"
                onClick={refreshLocalStatus}
                className="text-neutral-400 hover:text-white transition"
                title="Refresh local model status"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              <div className="flex items-center gap-1.5 text-neutral-300">
                {ollamaReady ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                ) : (
                  <XCircle className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                )}
                <span className="truncate">
                  LLM: {localStatus?.ollama.model ?? "qwen2.5:3b"}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-neutral-300">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                <span className="truncate">STT: whisper-base.en</span>
              </div>
              <div className="flex items-center gap-1.5 text-neutral-300">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                <span className="truncate">
                  TTS: Kokoro ({localStatus?.kokoro.voice ?? "bm_daniel"})
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-neutral-300">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                <span className="truncate">Lip Sync: wav2vec2 ONNX</span>
              </div>
            </div>
            {localStatus && !ollamaReady && (
              <p className="text-[11px] text-amber-300/90 pt-1">
                {localStatus.ollama.error ||
                  "Start Ollama and pull qwen2.5:3b to begin."}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2 pt-1">
            <Button
              type="button"
              onClick={() => startInterview(true)}
              className="h-11 w-full bg-emerald-500 text-neutral-950 hover:bg-emerald-400 font-semibold"
              disabled={!ollamaReady && Boolean(localStatus)}
            >
              <Mic className="mr-2 h-4 w-4" />
              Start Live Voice Interview
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => startInterview(false)}
              className="h-9 w-full border-white/15 bg-white/[0.03] text-neutral-200 hover:bg-white/10 text-xs"
              disabled={!ollamaReady && Boolean(localStatus)}
            >
              <MessageSquare className="mr-2 h-3.5 w-3.5" />
              Start with Typed Answers (Daniel still speaks)
            </Button>
            <p className="text-center text-[11px] text-neutral-500">
              First turn downloads local Whisper, Kokoro, and wav2vec2 ONNX
              weights once (~500 MB cached). Headphones recommended for barge-in.
            </p>
          </div>
        </div>
      )}

      {/* ACTIVE INTERVIEW VIEW */}
      {(interviewStatus === "active" || interviewStatus === "debriefing") && (
        <>
          <div className="flex items-center justify-between border-b border-white/10 bg-white/[0.02] px-5 py-2 text-xs">
            <span className="text-neutral-400">
              Phase:{" "}
              <span className="font-medium text-neutral-100">
                {INTERVIEW_PHASE_LABELS[phase]}
              </span>
            </span>
            <span className="text-neutral-400">
              {INTERVIEW_LEVEL_LABELS[config.level]} · {config.targetRole}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
            {turns.length === 0 && isLoading && (
              <div className="flex items-center gap-2 text-xs text-neutral-400 py-8 justify-center">
                <Loader2 className="h-4 w-4 animate-spin" />
                Daniel is warming up the local models and preparing his opening...
              </div>
            )}

            {turns.map((turn, idx) => {
              const isUser = turn.role === "user";
              return (
                <div
                  key={idx}
                  className={cn(
                    "flex flex-col gap-1",
                    isUser ? "items-end" : "items-start",
                  )}
                >
                  <div className="flex items-center gap-2 px-1">
                    <span className="text-[10px] font-medium uppercase tracking-wider text-neutral-500">
                      {isUser ? "You" : "Daniel"}
                    </span>
                    {!isUser && turn.facialExpression && (
                      <span className="rounded bg-white/5 px-1.5 py-0.5 text-[10px] text-neutral-400">
                        {EXPRESSION_LABELS[turn.facialExpression]}
                      </span>
                    )}
                    {!isUser && turn.stageNote && (
                      <span className="text-[10px] text-emerald-400/80">
                        · {turn.stageNote}
                      </span>
                    )}
                  </div>
                  <div
                    className={cn(
                      "max-w-[90%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed",
                      isUser
                        ? "bg-emerald-500/20 text-emerald-50 border border-emerald-500/30"
                        : "bg-white/[0.06] text-neutral-100 border border-white/10",
                    )}
                  >
                    {turn.content}
                  </div>
                </div>
              );
            })}

            {isTranscribing && (
              <div className="flex items-center justify-end gap-2 text-xs text-emerald-300">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Transcribing locally with Whisper...
              </div>
            )}

            {isLoading && turns.length > 0 && (
              <div className="flex items-center gap-2 text-xs text-neutral-400">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {interviewStatus === "debriefing"
                  ? "Generating your honest interview debrief..."
                  : "Daniel is thinking & synthesizing voice..."}
              </div>
            )}

            {activeError && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                {activeError}
              </div>
            )}

            <div ref={scrollEndRef} />
          </div>

          {/* Voice + Text Controls */}
          <div className="border-t border-white/10 bg-neutral-900/80 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={isMicActive ? "default" : "outline"}
                  onClick={toggleMic}
                  disabled={interviewStatus === "debriefing"}
                  className={cn(
                    "h-8 text-xs",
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

                {isMicActive && (
                  <div className="h-2 w-20 overflow-hidden rounded-full bg-white/10">
                    <div
                      className={cn(
                        "h-full transition-all duration-75",
                        isUserSpeaking ? "bg-emerald-400" : "bg-neutral-400",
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
                    className="h-7 px-2 text-[11px] text-amber-300 hover:text-amber-200 hover:bg-white/5"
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
                  className="h-7 px-2.5 text-[11px] font-medium"
                >
                  <Square className="mr-1 h-2.5 w-2.5" />
                  {interviewStatus === "debriefing"
                    ? "Exit"
                    : "End Interview"}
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
                placeholder="Speak into your mic or type an answer..."
                disabled={isLoading || interviewStatus === "debriefing"}
                className="min-h-[44px] max-h-24 resize-none border-white/15 bg-neutral-950 text-sm text-white placeholder:text-neutral-500"
              />
              <Button
                type="submit"
                size="icon"
                disabled={!draft.trim() || isLoading || interviewStatus === "debriefing"}
                className="h-11 w-11 shrink-0 bg-emerald-500 text-neutral-950 hover:bg-emerald-400"
              >
                <Send className="h-4 w-4" />
              </Button>
            </form>
          </div>
        </>
      )}

      {/* DEBRIEF VIEW */}
      {interviewStatus === "ended" && debrief && (
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-white">
                Interview Debrief
              </h2>
              <p className="text-xs text-neutral-400">
                {INTERVIEW_LEVEL_LABELS[config.level]} {config.targetRole} ·{" "}
                {INTERVIEW_MODE_LABELS[config.mode]} · {formatTimer(elapsedSeconds)}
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

          <div className="grid grid-cols-4 gap-2">
            {[
              { label: "Overall", value: debrief.overallScore },
              { label: "Tech", value: debrief.techScore },
              { label: "Comm", value: debrief.communicationScore },
              { label: "HR", value: debrief.hrScore },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-white/10 bg-white/[0.04] p-3 text-center"
              >
                <p className="text-[10px] uppercase tracking-wider text-neutral-400">
                  {item.label}
                </p>
                <p className={cn("text-xl font-bold mt-0.5", scoreColor(item.value))}>
                  {item.value}
                  <span className="text-xs text-neutral-500">/10</span>
                </p>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
            <p className="text-xs font-medium uppercase tracking-wider text-neutral-400 mb-1.5">
              Daniel&apos;s Summary
            </p>
            <p className="text-sm leading-relaxed text-neutral-200">
              {debrief.summary}
            </p>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium uppercase tracking-wider text-emerald-400">
              What worked well
            </p>
            <ul className="space-y-1.5">
              {debrief.strengths.map((item, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/[0.06] px-3 py-2 text-xs text-neutral-200"
                >
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium uppercase tracking-wider text-amber-300">
              What to sharpen next
            </p>
            <ul className="space-y-1.5">
              {debrief.improvements.map((item, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2 rounded-lg border border-amber-500/20 bg-amber-500/[0.06] px-3 py-2 text-xs text-neutral-200"
                >
                  <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex gap-2 pt-2">
            <Button
              type="button"
              onClick={resetInterview}
              className="flex-1 bg-emerald-500 text-neutral-950 hover:bg-emerald-400 font-semibold"
            >
              Start New Interview
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={handleCopyDebrief}
              className="border-white/15 bg-white/5 text-neutral-200 hover:bg-white/10"
            >
              {copied ? (
                <ClipboardCheck className="mr-1.5 h-4 w-4 text-emerald-400" />
              ) : (
                <Copy className="mr-1.5 h-4 w-4" />
              )}
              {copied ? "Copied" : "Copy"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};
