export const DECART_REALTIME_MODEL = "lucy-2.1";

// While a Decart session is streaming, local audio playback is delayed so
// the sound lands together with the round-tripped video instead of the
// instant 3D render. The SDK's measured glass-to-glass latency (g2gMs)
// drives the delay once available; this is the fallback until then.
export const DECART_AUDIO_SYNC_FALLBACK_MS = 300;

export const MAKE_IT_REAL_PROMPT =
  "Substitute the 3D animated character in the video with the real person from the reference image. " +
  "Photorealistic real human, natural skin texture, realistic hair, natural lighting, " +
  "sitting in a real cozy room filmed on a webcam. " +
  "Keep the head movement, facial expressions, eye blinks and lip movements exactly in sync with the input video.";

export type DecartStreamStatus = "idle" | "connecting" | "streaming" | "error";

export type StartDecartStreamOptions = {
  sourceCanvas: HTMLCanvasElement;
  referenceImage: Blob;
};

export type UseDecartRealtimeReturn = {
  status: DecartStreamStatus;
  error: string | null;
  remoteStream: MediaStream | null;
  /** Smoothed measured glass-to-glass latency (ms), null until measured. */
  latencyMs: number | null;
  elapsedSeconds: number;
  maxSessionSeconds: number | null;
  stopReason: string | null;
  start: (options: StartDecartStreamOptions) => Promise<void>;
  stop: () => void;
};
