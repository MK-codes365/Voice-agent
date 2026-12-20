"use client";

import {
  FC,
  PropsWithChildren,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { UIMessage } from "ai";
import {
  DEFAULT_INTERVIEW_CONFIG,
  InterviewConfig,
  InterviewDebrief,
  InterviewPhase,
  InterviewTurn,
} from "@/constants/interviewer";
import {
  InterviewDebriefApiResponse,
  LocalStatusResponse,
} from "@/api/interview-api";
import { FacialExpression } from "@/constants/facial-expressions";
import { AvatarAnimationType } from "@/components/avatar";
import { Phoneme } from "@/service/phoneme-recognizer/phoneme-recognizer-common";
import { useLipSyncManager } from "@/hooks/use-lip-sync-manager";
import { useLocalVoice } from "@/hooks/use-local-voice";
import { InterviewStatus, SpeechContext } from "./speech-context";

type StreamEvent =
  | {
      type: "meta";
      facialExpression: FacialExpression;
      animation: AvatarAnimationType;
      stageNote: string;
      phase: InterviewPhase;
      model: string;
      metaMs: number;
    }
  | {
      type: "chunk";
      index: number;
      text: string;
      facialExpression: FacialExpression;
      animation: AvatarAnimationType;
      audioBase64: string;
      mouthCues?: Phoneme;
      ttsError?: string;
      firstAudioMs?: number | null;
    }
  | {
      type: "done";
      text: string;
      facialExpression: FacialExpression;
      animation: AvatarAnimationType;
      stageNote: string;
      phase: InterviewPhase;
    }
  | {
      type: "error";
      error: string;
    };

export const SpeechProvider: FC<PropsWithChildren> = (props) => {
  const { children } = props;

  const {
    handleAudioChunk,
    stopSpeaking,
    unlockAudio,
    phonemes,
    animation,
    facialExpression,
    setFacialExpression,
    setAnimation,
    isSpeaking,
    getCurrentTime,
    getAudioLevel,
    setAudioDelayMs,
  } = useLipSyncManager();

  const [interviewStatus, setInterviewStatus] =
    useState<InterviewStatus>("setup");
  const [activePreviewExpression, setActivePreviewExpression] =
    useState<FacialExpression | null>(null);
  const [config, setConfig] = useState<InterviewConfig>(
    DEFAULT_INTERVIEW_CONFIG,
  );
  const [phase, setPhase] = useState<InterviewPhase>("intro");
  const [stageNote, setStageNote] = useState("");
  const [turns, setTurns] = useState<InterviewTurn[]>([]);
  const [debrief, setDebrief] = useState<InterviewDebrief | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [localStatus, setLocalStatus] = useState<LocalStatusResponse | null>(
    null,
  );

  const turnsRef = useRef<InterviewTurn[]>(turns);
  const configRef = useRef<InterviewConfig>(config);
  const inFlightRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const turnEventIdRef = useRef(1);

  useEffect(() => {
    turnsRef.current = turns;
  }, [turns]);

  useEffect(() => {
    configRef.current = config;
  }, [config]);

  const cancelActiveStream = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  }, []);

  const refreshLocalStatus = useCallback(async () => {
    try {
      const response = await fetch("/api/local-status", { cache: "no-store" });
      if (!response.ok) return;
      const data = (await response.json()) as LocalStatusResponse;
      setLocalStatus(data);
    } catch {
      // Keep previous status if server is restarting.
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/local-status", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: LocalStatusResponse | null) => {
        if (active && data) {
          setLocalStatus(data);
        }
      })
      .catch(() => {
        // Keep previous status if server is restarting.
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (interviewStatus !== "active") return;
    const id = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(id);
  }, [interviewStatus]);

  const runTurn = useCallback(
    async (action: "start" | "reply", message?: string) => {
      cancelActiveStream();
      const abortController = new AbortController();
      abortControllerRef.current = abortController;

      inFlightRef.current = true;
      setIsLoading(true);
      setError(null);
      setFacialExpression("thinking");
      setAnimation("Idle");
      setStageNote(
        action === "start" ? "Preparing opening..." : "Evaluating answer...",
      );

      const baseHistory = turnsRef.current;
      if (action === "reply" && message) {
        const userTurn: InterviewTurn = { role: "user", content: message };
        const nextHistory = [...baseHistory, userTurn];
        turnsRef.current = nextHistory;
        setTurns(nextHistory);
      }

      const eventId = turnEventIdRef.current++;
      let assistantTurnIndex = -1;
      let streamedText = "";
      let activeExpr: FacialExpression = "default";
      let activeAnim: AvatarAnimationType = "TalkingOne";
      let activeNote = "";
      let activePhase: InterviewPhase = phase;

      const upsertAssistantTurn = (content: string) => {
        const turnObj: InterviewTurn = {
          role: "assistant",
          content,
          facialExpression: activeExpr,
          animation: activeAnim,
          stageNote: activeNote,
          phase: activePhase,
        };
        if (assistantTurnIndex === -1) {
          assistantTurnIndex = turnsRef.current.length;
          const next = [...turnsRef.current, turnObj];
          turnsRef.current = next;
          setTurns(next);
        } else {
          const next = turnsRef.current.map((t, i) =>
            i === assistantTurnIndex ? turnObj : t,
          );
          turnsRef.current = next;
          setTurns(next);
        }
      };

      try {
        const response = await fetch("/api/interview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action,
            config: configRef.current,
            history: baseHistory,
            message,
            stream: true,
          }),
          signal: abortController.signal,
        });

        if (!response.ok || !response.body) {
          const errPayload = await response.json().catch(() => null);
          throw new Error(
            errPayload?.error ||
              `Interview request failed (${response.status})`,
          );
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          let nlIdx = buffer.indexOf("\n");
          while (nlIdx !== -1) {
            const line = buffer.slice(0, nlIdx).trim();
            buffer = buffer.slice(nlIdx + 1);
            if (line) {
              const event = JSON.parse(line) as StreamEvent;

              if (event.type === "meta") {
                activeExpr = event.facialExpression;
                activeAnim = event.animation;
                activeNote = event.stageNote;
                activePhase = event.phase;
                setPhase(event.phase);
                setStageNote(event.stageNote);
                setFacialExpression(event.facialExpression);
                setAnimation(event.animation);
              } else if (event.type === "chunk") {
                streamedText = streamedText
                  ? `${streamedText} ${event.text}`
                  : event.text;
                upsertAssistantTurn(streamedText);
                // Clear spinner as soon as Daniel begins delivering sentence 1.
                setIsLoading(false);

                if (event.audioBase64) {
                  handleAudioChunk({
                    eventId,
                    audioBase64: event.audioBase64,
                    mouthCues: event.mouthCues,
                    facialExpression: event.facialExpression,
                    animation: event.animation,
                    immediate: true,
                  });
                } else if (event.ttsError) {
                  setError(`Voice synthesis issue: ${event.ttsError}`);
                }
              } else if (event.type === "done") {
                activeExpr = event.facialExpression;
                activeAnim = event.animation;
                activeNote = event.stageNote;
                activePhase = event.phase;
                setPhase(event.phase);
                setStageNote(event.stageNote);
                if (event.text) {
                  upsertAssistantTurn(event.text);
                }
              } else if (event.type === "error") {
                throw new Error(event.error);
              }
            }
            nlIdx = buffer.indexOf("\n");
          }
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        console.error("[SpeechProvider] Interview turn failed:", err);
        setFacialExpression("default");
        setAnimation("Idle");
        setStageNote("");
        setError(
          err instanceof Error
            ? err.message
            : "Could not reach local interview models.",
        );
      } finally {
        if (abortControllerRef.current === abortController) {
          abortControllerRef.current = null;
          inFlightRef.current = false;
          setIsLoading(false);
        }
      }
    },
    [
      cancelActiveStream,
      handleAudioChunk,
      phase,
      setAnimation,
      setFacialExpression,
    ],
  );

  const sendInterviewMessage = useCallback(
    async (text: string) => {
      const cleaned = text.trim();
      if (!cleaned) return;
      unlockAudio();
      cancelActiveStream();
      stopSpeaking();
      await runTurn("reply", cleaned);
    },
    [cancelActiveStream, runTurn, stopSpeaking, unlockAudio],
  );

  const handleVoiceTranscript = useCallback(
    (text: string) => {
      void sendInterviewMessage(text);
    },
    [sendInterviewMessage],
  );

  const {
    isMicActive,
    isUserSpeaking,
    isTranscribing,
    micLevel,
    error: voiceError,
    startMic,
    stopMic,
    sendNow: sendVoiceNow,
  } = useLocalVoice({
    onSpeechStart: () => {
      cancelActiveStream();
      stopSpeaking();
      setStageNote("Listening...");
    },
    onTranscript: handleVoiceTranscript,
    isAgentSpeaking: isSpeaking,
    isAgentBusy: isLoading || interviewStatus !== "active",
  });

  const startInterview = useCallback(
    async (withVoice: boolean) => {
      unlockAudio();
      cancelActiveStream();
      stopSpeaking();
      setDebrief(null);
      setError(null);
      setElapsedSeconds(0);
      turnsRef.current = [];
      setTurns([]);
      setPhase("intro");
      setInterviewStatus("active");

      if (withVoice) {
        await startMic();
      }
      await runTurn("start");
    },
    [cancelActiveStream, runTurn, startMic, stopSpeaking, unlockAudio],
  );

  const endInterviewWithDebrief = useCallback(async () => {
    stopMic();
    cancelActiveStream();
    stopSpeaking();

    if (turnsRef.current.filter((t) => t.role === "user").length === 0) {
      setInterviewStatus("setup");
      setStageNote("");
      return;
    }

    setInterviewStatus("debriefing");
    setIsLoading(true);
    setError(null);
    setFacialExpression("thinking");
    setStageNote("Writing interview debrief...");

    try {
      const response = await fetch("/api/interview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "debrief",
          config: configRef.current,
          history: turnsRef.current,
        }),
      });
      const payload = (await response.json()) as InterviewDebriefApiResponse & {
        error?: string;
      };
      if (!response.ok) {
        throw new Error(
          payload.error || `Debrief request failed (${response.status})`,
        );
      }
      setDebrief(payload.debrief);
      setInterviewStatus("ended");
      setFacialExpression(
        payload.debrief.overallScore >= 7 ? "impressed" : "default",
      );
      setAnimation("Idle");
      setStageNote(payload.debrief.verdict);
    } catch (err) {
      console.error("[SpeechProvider] Debrief failed:", err);
      setInterviewStatus("active");
      setFacialExpression("default");
      setError(
        err instanceof Error ? err.message : "Could not generate debrief.",
      );
    } finally {
      setIsLoading(false);
    }
  }, [
    cancelActiveStream,
    setAnimation,
    setFacialExpression,
    stopMic,
    stopSpeaking,
  ]);

  const resetInterview = useCallback(() => {
    stopMic();
    cancelActiveStream();
    stopSpeaking();
    turnsRef.current = [];
    setTurns([]);
    setDebrief(null);
    setError(null);
    setStageNote("");
    setElapsedSeconds(0);
    setPhase("intro");
    setFacialExpression("default");
    setAnimation("Idle");
    setInterviewStatus("setup");
    void refreshLocalStatus();
  }, [
    cancelActiveStream,
    refreshLocalStatus,
    setAnimation,
    setFacialExpression,
    stopMic,
    stopSpeaking,
  ]);

  const previewExpression = useCallback(
    (expr: FacialExpression | null) => {
      setActivePreviewExpression(expr);
      setFacialExpression(expr ?? "default");
      if (expr === "thinking" || expr === "skeptical" || expr === "concerned") {
        setAnimation("ThoughtfulHeadShake");
      } else if (expr === "surprised") {
        setAnimation("Surprised");
      } else if (expr === "impressed" || expr === "smile") {
        setAnimation("HappyIdle");
      } else {
        setAnimation("Idle");
      }
    },
    [setAnimation, setFacialExpression],
  );

  const toggleMic = useCallback(async () => {
    unlockAudio();
    if (isMicActive) {
      stopMic();
    } else {
      await startMic();
    }
  }, [isMicActive, startMic, stopMic, unlockAudio]);

  const chatMessages = useMemo<UIMessage[]>(
    () =>
      turns.map((turn, index) => ({
        id: `turn-${index}`,
        role: turn.role,
        content: turn.content,
        parts: [{ type: "text", text: turn.content }],
      })),
    [turns],
  );

  return (
    <SpeechContext.Provider
      value={{
        facialExpression,
        animation,
        previewExpression,
        activePreviewExpression,
        phonemes,
        isSpeaking,
        isLoading,
        getCurrentTime,
        getAudioLevel,
        setAudioDelayMs,
        stopSpeaking,

        interviewStatus,
        config,
        setConfig,
        phase,
        stageNote,
        turns,
        debrief,
        error,
        elapsedSeconds,
        localStatus,
        refreshLocalStatus,

        startInterview,
        sendInterviewMessage,
        endInterviewWithDebrief,
        resetInterview,

        isMicActive,
        isUserSpeaking,
        isTranscribing,
        micLevel,
        voiceError,
        toggleMic,
        sendVoiceNow,

        tts: sendInterviewMessage,
        chatMessages,
        startConversation: startMic,
        stopConversation: async () => stopMic(),
        hasConversationStarted: isMicActive,
      }}
    >
      {children}
    </SpeechContext.Provider>
  );
};
