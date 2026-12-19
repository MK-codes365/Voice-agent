"use client";

import { useCallback, useRef, useState } from "react";
import { Canvas } from "@/components/canvas";
import { Scenario } from "@/components/scenario";
import { MakeItReal } from "@/components/make-it-real";
import { InterviewPanel } from "@/components/interview-panel";
import { useSpeech } from "@/providers/speech-provider";
import { EXPRESSION_LABELS } from "@/constants/interviewer";

export const AvatarStage = () => {
  const canvasContainerRef = useRef<HTMLDivElement>(null);
  const [showMakeItReal, setShowMakeItReal] = useState(false);
  const {
    facialExpression,
    isSpeaking,
    isLoading,
    isUserSpeaking,
    isTranscribing,
    stageNote,
    interviewStatus,
  } = useSpeech();

  const getSourceCanvas = useCallback(
    () => canvasContainerRef.current?.querySelector("canvas") ?? null,
    [],
  );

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
            : "Ready";

  const statusDotClass = isSpeaking
    ? "bg-emerald-400 animate-pulse"
    : isLoading || isTranscribing
      ? "bg-amber-400 animate-pulse"
      : isUserSpeaking
        ? "bg-sky-400 animate-pulse"
        : "bg-neutral-400";

  return (
    <div className="fixed inset-0 flex flex-col md:flex-row bg-neutral-950">
      <div
        ref={canvasContainerRef}
        className="relative h-[45%] w-full md:h-full md:w-[56%]"
      >
        <Canvas
          shadows
          camera={{ position: [0, 0, 0], fov: 28 }}
          gl={{ preserveDrawingBuffer: true }}
        >
          <Scenario />
        </Canvas>

        {/* Live Interviewer Status + Facial Expression Readout */}
        <div className="pointer-events-none absolute left-4 top-4 flex flex-col gap-2">
          <div className="flex items-center gap-2 rounded-full border border-white/15 bg-black/55 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-md">
            <span className={`h-2 w-2 rounded-full ${statusDotClass}`} />
            <span>{statusLabel}</span>
            <span className="text-white/40">·</span>
            <span className="text-emerald-300">
              {EXPRESSION_LABELS[facialExpression]}
            </span>
          </div>

          {stageNote && interviewStatus === "active" && (
            <div className="w-fit rounded-lg border border-white/10 bg-black/45 px-2.5 py-1 text-[11px] text-neutral-200 backdrop-blur-md">
              {stageNote}
            </div>
          )}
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
