"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  createDecartClient,
  models,
  resolveFpsNumber,
  RealTimeClient,
} from "@decartai/sdk";
import { getDecartToken } from "@/api/decart-token-api";
import {
  DECART_REALTIME_MODEL,
  DecartStreamStatus,
  MAKE_IT_REAL_PROMPT,
  StartDecartStreamOptions,
  UseDecartRealtimeReturn,
} from "./decart-common";

export const useDecartRealtime = (): UseDecartRealtimeReturn => {
  const [status, setStatus] = useState<DecartStreamStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [maxSessionSeconds, setMaxSessionSeconds] = useState<number | null>(
    null,
  );
  const [stopReason, setStopReason] = useState<string | null>(null);

  const clientRef = useRef<RealTimeClient | null>(null);
  const inputStreamRef = useRef<MediaStream | null>(null);
  const animationFrameRef = useRef<number>(0);
  const smoothedLatencyRef = useRef<number | null>(null);

  const stop = useCallback(() => {
    cancelAnimationFrame(animationFrameRef.current);
    clientRef.current?.disconnect();
    clientRef.current = null;
    inputStreamRef.current?.getTracks().forEach((track) => track.stop());
    inputStreamRef.current = null;
    smoothedLatencyRef.current = null;
    setLatencyMs(null);
    setRemoteStream(null);
    setStatus("idle");
  }, []);

  const start = useCallback(
    async (options: StartDecartStreamOptions) => {
      const { sourceCanvas, referenceImage } = options;

      stop();
      setError(null);
      setStopReason(null);
      setElapsedSeconds(0);
      setStatus("connecting");

      try {
        const { apiKey, maxSessionSeconds: sessionCap } =
          await getDecartToken();
        setMaxSessionSeconds(sessionCap ?? null);

        const model = models.realtime(DECART_REALTIME_MODEL);
        const fps = resolveFpsNumber(model.fps, 25);

        // Re-composite the avatar canvas onto a canvas matching the model's
        // expected resolution, cover-fitted, so WebRTC sends exactly what
        // the model was trained on.
        const composite = document.createElement("canvas");
        composite.width = model.width;
        composite.height = model.height;
        const context = composite.getContext("2d");
        if (!context) {
          throw new Error("Could not create compositing canvas context");
        }

        const draw = () => {
          const scale = Math.max(
            composite.width / sourceCanvas.width,
            composite.height / sourceCanvas.height,
          );
          const width = sourceCanvas.width * scale;
          const height = sourceCanvas.height * scale;
          // Center horizontally but anchor to the top: the avatar's head
          // lives in the upper part of the tall canvas, so cropping the
          // bottom (not both ends) keeps the face in Decart's input frame.
          context.drawImage(
            sourceCanvas,
            (composite.width - width) / 2,
            0,
            width,
            height,
          );
          animationFrameRef.current = requestAnimationFrame(draw);
        };
        draw();

        const inputStream = composite.captureStream(fps);
        inputStreamRef.current = inputStream;

        const client = createDecartClient({ apiKey });
        clientRef.current = await client.realtime.connect(inputStream, {
          model,
          onRemoteStream: (stream) => {
            setRemoteStream(stream);
            setStatus("streaming");
          },
          onConnectionChange: (state) => {
            console.log("[Decart]", "Connection state:", state);
            if (state === "disconnected") {
              setStatus((current) =>
                current === "error" ? current : "idle",
              );
            }
          },
          // Opt into the SDK's frame-metadata latency measurement; g2gMs is
          // the real capture→display latency through the model and drives
          // the audio sync delay.
          debugQuality: true,
          onConnectionQuality: (report) => {
            const g2g = report.metrics.g2gMs;
            if (g2g == null || report.warmingUp) {
              return;
            }
            const previous = smoothedLatencyRef.current;
            const smoothed = previous == null ? g2g : previous * 0.7 + g2g * 0.3;
            smoothedLatencyRef.current = smoothed;
            setLatencyMs(Math.round(Math.min(Math.max(smoothed, 100), 1500)));
          },
          initialState: {
            prompt: { text: MAKE_IT_REAL_PROMPT, enhance: true },
            image: referenceImage,
          },
        });

        clientRef.current.on("generationEnded", ({ seconds, reason }) => {
          console.log("[Decart]", "Generation ended:", reason, seconds);
          setStopReason(
            `Session ended by Decart after ${Math.round(seconds)}s (${reason})`,
          );
          stop();
        });
      } catch (e) {
        console.error("[Decart]", "Failed to start realtime stream", e);
        stop();
        setError(e instanceof Error ? e.message : "Failed to start stream");
        setStatus("error");
      }
    },
    [stop],
  );

  useEffect(() => stop, [stop]);

  // Kill the session if the tab is closed or backgrounded away, so a
  // forgotten tab can't keep burning credits.
  useEffect(() => {
    window.addEventListener("pagehide", stop);
    return () => window.removeEventListener("pagehide", stop);
  }, [stop]);

  useEffect(() => {
    if (status !== "streaming") {
      return;
    }
    const startedAt = Date.now();
    const interval = setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);
    return () => clearInterval(interval);
  }, [status]);

  return {
    status,
    error,
    remoteStream,
    latencyMs,
    elapsedSeconds,
    maxSessionSeconds,
    stopReason,
    start,
    stop,
  };
};
