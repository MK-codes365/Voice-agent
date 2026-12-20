"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  Captions,
  CaptionsOff,
  RotateCcw,
  Smile,
} from "lucide-react";
import { Canvas } from "@/components/canvas";
import { CameraPreset, Scenario } from "@/components/scenario";
import { MakeItReal } from "@/components/make-it-real";
import { InterviewPanel } from "@/components/interview-panel";
import { useSpeech } from "@/providers/speech-provider";
import { EXPRESSION_LABELS } from "@/constants/interviewer";
import { FacialExpression } from "@/constants/facial-expressions";
import { cn } from "@/utils/cn";

const PREVIEW_EXPRESSIONS: FacialExpression[] = [
  "default",
  "thinking",
  "skeptical",
  "impressed",
  "concerned",
  "surprised",
  "smile",
];

const MOOD_GLOW: Record<FacialExpression, string> = {
  default: "from-slate-500/20 via-transparent to-emerald-500/10",
  thinking: "from-sky-500/25 via-transparent to-indigo-500/15",
  skeptical: "from-amber-500/30 via-transparent to-orange-500/15",
  impressed: "from-emerald-500/35 via-transparent to-teal-400/20",
  concerned: "from-rose-500/30 via-transparent to-red-500/15",
  surprised: "from-violet-500/30 via-transparent to-fuchsia-500/15",
  smile: "from-emerald-400/30 via-transparent to-cyan-400/15",
  sad: "from-slate-600/30 via-transparent to-blue-900/20",
  angry: "from-red-600/30 via-transparent to-orange-600/20",
  funnyFace: "from-yellow-400/25 via-transparent to-pink-500/15",
  crazy: "from-pink-500/25 via-transparent to-purple-500/15",
};

const MOOD_BADGE: Record<FacialExpression, string> = {
  default: "text-neutral-200 border-white/15 bg-white/5",
  thinking: "text-sky-200 border-sky-400/40 bg-sky-500/15",
  skeptical: "text-amber-200 border-amber-400/40 bg-amber-500/15",
  impressed: "text-emerald-200 border-emerald-400/40 bg-emerald-500/15",
  concerned: "text-rose-200 border-rose-400/40 bg-rose-500/15",
  surprised: "text-violet-200 border-violet-400/40 bg-violet-500/15",
  smile: "text-emerald-200 border-emerald-400/40 bg-emerald-500/15",
  sad: "text-blue-200 border-blue-400/40 bg-blue-500/15",
  angry: "text-red-200 border-red-400/40 bg-red-500/15",
  funnyFace: "text-yellow-200 border-yellow-400/40 bg-yellow-500/15",
  crazy: "text-pink-200 border-pink-400/40 bg-pink-500/15",
};

const WAVE_BAR_COUNT = 18;
const CAMERA_ORDER: CameraPreset[] = ["closeup", "portrait", "wide"];
const CAMERA_LABELS: Record<CameraPreset, string> = {
  closeup: "Close-Up",
  portrait: "Portrait",
  wide: "Wide",
};

export const AvatarStage = () => {
  const canvasContainerRef = useRef<HTMLDivElement>(null);
  const barRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const [showMakeItReal, setShowMakeItReal] = useState(false);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>("portrait");
  const [resetSignal, setResetSignal] = useState(0);
  const [showCaptions, setShowCaptions] = useState(true);
  const [showExpressions, setShowExpressions] = useState(false);

  const {
    facialExpression,
    previewExpression,
    activePreviewExpression,
    isSpeaking,
    isLoading,
    isUserSpeaking,
    isTranscribing,
    stageNote,
    interviewStatus,
    turns,
    getAudioLevel,
    micLevel,
    toggleMic,
    sendVoiceNow,
    stopSpeaking,
  } = useSpeech();

  const micLevelRef = useRef(micLevel);
  const isSpeakingRef = useRef(isSpeaking);
  const isUserSpeakingRef = useRef(isUserSpeaking);

  useEffect(() => {
    micLevelRef.current = micLevel;
    isSpeakingRef.current = isSpeaking;
    isUserSpeakingRef.current = isUserSpeaking;
  }, [micLevel, isSpeaking, isUserSpeaking]);

  // 60fps audio equalizer bar animation via direct DOM refs (zero React rerenders).
  useEffect(() => {
    let rafId = 0;
    const tick = (now: number) => {
      const speaking = isSpeakingRef.current;
      const listening = isUserSpeakingRef.current;
      const baseLevel = speaking
        ? Math.max(0.18, getAudioLevel())
        : listening
          ? Math.max(0.16, micLevelRef.current)
          : 0.06;

      for (let i = 0; i < WAVE_BAR_COUNT; i++) {
        const el = barRefs.current[i];
        if (!el) continue;
        const centerBias =
          1 - Math.abs(i - (WAVE_BAR_COUNT - 1) / 2) / (WAVE_BAR_COUNT / 2);
        const ripple =
          0.55 +
          0.45 * Math.sin(now * (speaking ? 0.014 : 0.008) + i * 0.62);
        const scaleY = Math.min(
          1,
          Math.max(0.14, baseLevel * (0.4 + centerBias * 0.85) * ripple),
        );
        el.style.transform = `scaleY(${scaleY.toFixed(3)})`;
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [getAudioLevel]);

  // Keyboard shortcuts: Space toggles mic/send, Escape interrupts Daniel.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement | null)?.tagName;
      const isEditable =
        tag === "INPUT" ||
        tag === "TEXTAREA" ||
        tag === "BUTTON" ||
        (event.target as HTMLElement | null)?.isContentEditable;

      if (event.key === "Escape" && isSpeakingRef.current) {
        stopSpeaking();
        return;
      }
      if (
        event.code === "Space" &&
        !isEditable &&
        interviewStatus === "active"
      ) {
        event.preventDefault();
        if (isUserSpeakingRef.current) {
          sendVoiceNow();
        } else {
          void toggleMic();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [interviewStatus, sendVoiceNow, stopSpeaking, toggleMic]);

  const getSourceCanvas = useCallback(
    () => canvasContainerRef.current?.querySelector("canvas") ?? null,
    [],
  );

  const cycleCamera = () => {
    const idx = CAMERA_ORDER.indexOf(cameraPreset);
    setCameraPreset(CAMERA_ORDER[(idx + 1) % CAMERA_ORDER.length]);
  };

  const statusLabel = isLoading
    ? "Daniel is thinking..."
    : isSpeaking
      ? "Daniel is speaking"
      : isTranscribing
        ? "Transcribing..."
        : isUserSpeaking
          ? "Listening to you..."
          : interviewStatus === "active"
            ? "Your turn"
            : "Live Stage Ready";

  const statusDotClass = isSpeaking
    ? "bg-emerald-400"
    : isLoading || isTranscribing
      ? "bg-amber-400"
      : isUserSpeaking
        ? "bg-sky-400"
        : "bg-neutral-400";

  const lastDanielTurn = [...turns]
    .reverse()
    .find((t) => t.role === "assistant");

  const activeBarColor = isSpeaking
    ? "bg-emerald-400"
    : isUserSpeaking
      ? "bg-sky-400"
      : "bg-white/35";

  return (
    <div className="fixed inset-0 flex flex-col md:flex-row bg-neutral-950">
      <div
        ref={canvasContainerRef}
        className="relative h-[45%] w-full overflow-hidden md:h-full md:w-[56%]"
      >
        <Canvas
          shadows
          camera={{ position: [0, 0, 0], fov: 28 }}
          gl={{ preserveDrawingBuffer: true }}
        >
          <Scenario cameraPreset={cameraPreset} resetSignal={resetSignal} />
        </Canvas>

        {/* Mood-reactive ambient border glow */}
        <div
          className={cn(
            "pointer-events-none absolute inset-0 bg-gradient-to-tr transition-opacity duration-700",
            MOOD_GLOW[facialExpression],
            isSpeaking || isUserSpeaking || interviewStatus === "active"
              ? "opacity-100"
              : "opacity-60",
          )}
        />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />

        {/* Top-left Live Call Status + Mood Readout */}
        <div className="pointer-events-none absolute left-4 top-4 flex flex-col gap-2">
          <div className="flex items-center gap-2 rounded-full border border-white/15 bg-black/60 px-3 py-1.5 text-xs font-medium text-white shadow-lg backdrop-blur-md">
            <span className="relative flex h-2.5 w-2.5">
              {(isSpeaking || isLoading || isTranscribing || isUserSpeaking) && (
                <span
                  className={cn(
                    "absolute inline-flex h-full w-full rounded-full opacity-75 animate-ping",
                    statusDotClass,
                  )}
                />
              )}
              <span
                className={cn(
                  "relative inline-flex h-2.5 w-2.5 rounded-full",
                  statusDotClass,
                )}
              />
            </span>
            <span>{statusLabel}</span>
            <span
              className={cn(
                "rounded-full border px-2 py-0.5 text-[10px] font-semibold transition-colors duration-300",
                MOOD_BADGE[facialExpression],
              )}
            >
              {EXPRESSION_LABELS[facialExpression]}
            </span>
          </div>

          {stageNote && interviewStatus === "active" && (
            <div className="animate-msg-in w-fit rounded-lg border border-white/10 bg-black/50 px-2.5 py-1 text-[11px] text-neutral-200 backdrop-blur-md">
              {stageNote}
            </div>
          )}
        </div>

        {/* Top-right Interactive Camera & Stage Controls */}
        <div className="absolute right-4 top-4 flex items-center gap-1.5">
          <button
            type="button"
            onClick={cycleCamera}
            className="flex items-center gap-1.5 rounded-full border border-white/15 bg-black/55 px-2.5 py-1.5 text-[11px] font-medium text-neutral-100 backdrop-blur-md transition hover:scale-[1.03] hover:bg-black/80 active:scale-95"
            title="Switch camera framing"
          >
            <Camera className="h-3.5 w-3.5 text-emerald-300" />
            <span>{CAMERA_LABELS[cameraPreset]}</span>
          </button>

          <button
            type="button"
            onClick={() => setResetSignal((n) => n + 1)}
            className="rounded-full border border-white/15 bg-black/55 p-1.5 text-neutral-200 backdrop-blur-md transition hover:scale-105 hover:bg-black/80 active:scale-95"
            title="Reset camera view"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setShowCaptions((v) => !v)}
            className={cn(
              "rounded-full border p-1.5 backdrop-blur-md transition hover:scale-105 active:scale-95",
              showCaptions
                ? "border-emerald-400/40 bg-emerald-500/20 text-emerald-200"
                : "border-white/15 bg-black/55 text-neutral-300 hover:bg-black/80",
            )}
            title={showCaptions ? "Hide live captions" : "Show live captions"}
          >
            {showCaptions ? (
              <Captions className="h-3.5 w-3.5" />
            ) : (
              <CaptionsOff className="h-3.5 w-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowExpressions((v) => !v)}
            className={cn(
              "rounded-full border p-1.5 backdrop-blur-md transition hover:scale-105 active:scale-95",
              showExpressions
                ? "border-emerald-400/40 bg-emerald-500/20 text-emerald-200"
                : "border-white/15 bg-black/55 text-neutral-300 hover:bg-black/80",
            )}
            title="Preview Daniel's facial expressions"
          >
            <Smile className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Bottom Overlay: Live Caption + Reactive Equalizer + Expression Tester */}
        <div className="pointer-events-none absolute inset-x-4 bottom-4 flex flex-col items-center gap-2.5">
          {showCaptions &&
            interviewStatus === "active" &&
            lastDanielTurn?.content && (
              <div className="animate-msg-in max-w-xl rounded-xl border border-white/10 bg-black/65 px-4 py-2 text-center text-xs leading-relaxed text-neutral-100 shadow-xl backdrop-blur-md sm:text-sm">
                {lastDanielTurn.content}
              </div>
            )}

          <div className="flex w-full items-end justify-between gap-3">
            {/* Expression preview bar */}
            <div className="pointer-events-auto flex flex-wrap items-center gap-1">
              {showExpressions && (
                <div className="animate-msg-in flex flex-wrap items-center gap-1 rounded-2xl border border-white/15 bg-black/70 p-1.5 backdrop-blur-md">
                  {PREVIEW_EXPRESSIONS.map((expr) => {
                    const active =
                      (activePreviewExpression ?? facialExpression) === expr;
                    return (
                      <button
                        key={expr}
                        type="button"
                        onClick={() =>
                          previewExpression(
                            activePreviewExpression === expr ? null : expr,
                          )
                        }
                        className={cn(
                          "rounded-full border px-2 py-0.5 text-[10px] font-medium transition hover:scale-105 active:scale-95",
                          active
                            ? MOOD_BADGE[expr]
                            : "border-transparent bg-white/5 text-neutral-300 hover:bg-white/15",
                        )}
                      >
                        {EXPRESSION_LABELS[expr]}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Live Reactive Audio Waveform */}
            <div className="flex items-center gap-1 rounded-full border border-white/15 bg-black/60 px-3.5 py-2 backdrop-blur-md">
              {Array.from({ length: WAVE_BAR_COUNT }).map((_, i) => (
                <span
                  key={i}
                  ref={(el) => {
                    barRefs.current[i] = el;
                  }}
                  style={{ transform: "scaleY(0.18)" }}
                  className={cn(
                    "h-5 w-1 origin-center rounded-full transition-colors duration-200",
                    activeBarColor,
                  )}
                />
              ))}
            </div>

            {/* Shortcut hint */}
            <div className="hidden items-center gap-1.5 rounded-full border border-white/10 bg-black/45 px-2.5 py-1 text-[10px] text-neutral-400 backdrop-blur-md lg:flex">
              {interviewStatus === "active" ? (
                <>
                  <kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-neutral-200">
                    Space
                  </kbd>
                  <span>Mic</span>
                  <span className="text-white/25">·</span>
                  <kbd className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-neutral-200">
                    Esc
                  </kbd>
                  <span>Stop</span>
                </>
              ) : (
                <span>Drag to orbit · Scroll to zoom</span>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="relative z-20 h-[55%] w-full md:h-full md:w-[44%]">
        {showMakeItReal ? (
          <div className="relative h-full w-full">
            <button
              type="button"
              onClick={() => setShowMakeItReal(false)}
              className="absolute right-3 top-3 z-30 rounded-full border border-white/15 bg-black/70 px-3 py-1 text-xs text-white backdrop-blur-md hover:bg-black/90"
            >
              Back to Interview
            </button>
            <MakeItReal getSourceCanvas={getSourceCanvas} />
          </div>
        ) : (
          <InterviewPanel
            showMakeItReal={showMakeItReal}
            onToggleMakeItReal={() => setShowMakeItReal((prev) => !prev)}
          />
        )}
      </div>
    </div>
  );
};
