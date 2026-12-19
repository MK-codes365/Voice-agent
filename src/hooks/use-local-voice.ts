"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  concatInt16Arrays,
  int16ToBase64,
  resampleFloat32ToInt16,
} from "@/utils/resample-pcm";

export type UseLocalVoiceOptions = {
  /** Called when the user starts speaking (used for instant barge-in). */
  onSpeechStart?: () => void;
  /** Called with the final transcribed text from local Whisper STT. */
  onTranscript: (text: string) => void;
  /** True while Daniel is speaking aloud (raises threshold to avoid speaker echo). */
  isAgentSpeaking: boolean;
  /** True while Daniel is thinking / loading (pauses auto-capture). */
  isAgentBusy: boolean;
};

const TARGET_SAMPLE_RATE = 16000;
const MIN_SPEECH_MS = 160;
const SILENCE_HANGOVER_MS = 900;
const MAX_UTTERANCE_MS = 35_000;
const BASE_SPEECH_THRESHOLD = 0.022;
const BARGE_IN_MULTIPLIER = 2.6;

export const useLocalVoice = (options: UseLocalVoiceOptions) => {
  const { onSpeechStart, onTranscript, isAgentSpeaking, isAgentBusy } = options;

  const [isMicActive, setIsMicActive] = useState(false);
  const [isUserSpeaking, setIsUserSpeaking] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const muteGainRef = useRef<GainNode | null>(null);

  const chunksRef = useRef<Int16Array[]>([]);
  const preRollRef = useRef<Int16Array[]>([]);
  const noiseFloorRef = useRef<number>(0.008);
  const isSpeakingRef = useRef<boolean>(false);
  const speechStartedAtRef = useRef<number>(0);
  const lastVoiceAtRef = useRef<number>(0);
  const voiceStreakMsRef = useRef<number>(0);
  const isTranscribingRef = useRef<boolean>(false);

  const isAgentSpeakingRef = useRef(isAgentSpeaking);
  const isAgentBusyRef = useRef(isAgentBusy);
  const onSpeechStartRef = useRef(onSpeechStart);
  const onTranscriptRef = useRef(onTranscript);

  useEffect(() => {
    isAgentSpeakingRef.current = isAgentSpeaking;
  }, [isAgentSpeaking]);

  useEffect(() => {
    isAgentBusyRef.current = isAgentBusy;
  }, [isAgentBusy]);

  useEffect(() => {
    onSpeechStartRef.current = onSpeechStart;
  }, [onSpeechStart]);

  useEffect(() => {
    onTranscriptRef.current = onTranscript;
  }, [onTranscript]);

  const flushUtterance = useCallback(async () => {
    const captured = chunksRef.current;
    chunksRef.current = [];
    isSpeakingRef.current = false;
    voiceStreakMsRef.current = 0;
    setIsUserSpeaking(false);

    if (captured.length === 0 || isTranscribingRef.current) {
      return;
    }

    const merged = concatInt16Arrays(captured);
    const durationSec = merged.length / TARGET_SAMPLE_RATE;
    if (durationSec < 0.35) {
      return;
    }

    isTranscribingRef.current = true;
    setIsTranscribing(true);
    setError(null);

    try {
      const audioBase64 = int16ToBase64(merged);
      const response = await fetch("/api/transcribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ audioBase64 }),
      });

      if (!response.ok) {
        const errBody = await response.json().catch(() => null);
        throw new Error(errBody?.error || `STT failed (${response.status})`);
      }

      const data = (await response.json()) as { text?: string };
      const text = data.text?.trim() ?? "";
      if (text) {
        onTranscriptRef.current(text);
      }
    } catch (err) {
      console.error("[LocalVoice] Transcription failed:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Local Whisper transcription failed.",
      );
    } finally {
      isTranscribingRef.current = false;
      setIsTranscribing(false);
    }
  }, []);

  const stopMic = useCallback(() => {
    chunksRef.current = [];
    preRollRef.current = [];
    isSpeakingRef.current = false;
    voiceStreakMsRef.current = 0;

    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    if (sourceRef.current) {
      sourceRef.current.disconnect();
      sourceRef.current = null;
    }
    if (muteGainRef.current) {
      muteGainRef.current.disconnect();
      muteGainRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }

    setIsMicActive(false);
    setIsUserSpeaking(false);
    setMicLevel(0);
  }, []);

  const startMic = useCallback(async () => {
    if (streamRef.current) return;
    setError(null);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
      streamRef.current = stream;

      const context = new AudioContext();
      if (context.state === "suspended") {
        await context.resume();
      }
      audioContextRef.current = context;

      const source = context.createMediaStreamSource(stream);
      sourceRef.current = source;

      // Keep the processor graph live without playing mic audio back to speakers.
      const muteGain = context.createGain();
      muteGain.gain.value = 0;
      muteGainRef.current = muteGain;

      const bufferSize = 4096;
      const processor = context.createScriptProcessor(bufferSize, 1, 1);
      processorRef.current = processor;

      const frameMs = (bufferSize / context.sampleRate) * 1000;

      processor.onaudioprocess = (event) => {
        if (isTranscribingRef.current || isAgentBusyRef.current) {
          setMicLevel(0);
          return;
        }

        const input = event.inputBuffer.getChannelData(0);
        let sumSquares = 0;
        for (let i = 0; i < input.length; i++) {
          sumSquares += input[i] * input[i];
        }
        const rms = Math.sqrt(sumSquares / input.length);
        const normalizedLevel = Math.min(1, rms * 10);
        setMicLevel(normalizedLevel);

        const pcmChunk = resampleFloat32ToInt16(
          input,
          context.sampleRate,
          TARGET_SAMPLE_RATE,
        );

        // Keep a tiny rolling pre-roll buffer (~350ms) so initial consonants aren't clipped.
        preRollRef.current.push(pcmChunk);
        if (preRollRef.current.length > 4) {
          preRollRef.current.shift();
        }

        const now = Date.now();
        const dynamicFloor = Math.max(
          BASE_SPEECH_THRESHOLD,
          noiseFloorRef.current * 2.8,
        );
        const threshold = isAgentSpeakingRef.current
          ? dynamicFloor * BARGE_IN_MULTIPLIER
          : dynamicFloor;

        if (!isSpeakingRef.current) {
          // Slowly adapt ambient noise floor while idle.
          if (rms < dynamicFloor * 0.85) {
            noiseFloorRef.current = noiseFloorRef.current * 0.94 + rms * 0.06;
          }

          if (rms > threshold) {
            voiceStreakMsRef.current += frameMs;
            if (voiceStreakMsRef.current >= MIN_SPEECH_MS) {
              isSpeakingRef.current = true;
              speechStartedAtRef.current = now;
              lastVoiceAtRef.current = now;
              chunksRef.current = [...preRollRef.current];
              setIsUserSpeaking(true);
              onSpeechStartRef.current?.();
            }
          } else {
            voiceStreakMsRef.current = Math.max(
              0,
              voiceStreakMsRef.current - frameMs * 0.6,
            );
          }
          return;
        }

        // Actively recording an utterance.
        chunksRef.current.push(pcmChunk);
        if (rms > BASE_SPEECH_THRESHOLD * 0.9) {
          lastVoiceAtRef.current = now;
        }

        const silenceMs = now - lastVoiceAtRef.current;
        const utteranceMs = now - speechStartedAtRef.current;
        if (silenceMs >= SILENCE_HANGOVER_MS || utteranceMs >= MAX_UTTERANCE_MS) {
          void flushUtterance();
        }
      };

      source.connect(processor);
      processor.connect(muteGain);
      muteGain.connect(context.destination);

      setIsMicActive(true);
    } catch (err) {
      console.error("[LocalVoice] Mic access failed:", err);
      stopMic();
      setError(
        err instanceof Error
          ? err.message
          : "Microphone permission was denied or no mic was found.",
      );
    }
  }, [flushUtterance, stopMic]);

  const sendNow = useCallback(() => {
    if (isSpeakingRef.current && chunksRef.current.length > 0) {
      void flushUtterance();
    }
  }, [flushUtterance]);

  useEffect(() => {
    return () => {
      stopMic();
    };
  }, [stopMic]);

  return {
    isMicActive,
    isUserSpeaking,
    isTranscribing,
    micLevel,
    error,
    startMic,
    stopMic,
    sendNow,
  };
};
