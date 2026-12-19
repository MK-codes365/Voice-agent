import { useEffect, useRef, useState, useCallback } from "react";

const base64ToArrayBuffer = (base64: string): ArrayBuffer => {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes.buffer;
};

type UsePcmPlayerOptions = {
  onAudioPlaying?: () => void;
  onAudioPlayed?: () => void;
};

export const usePcmPlayer = (options: UsePcmPlayerOptions = {}) => {
  const { onAudioPlaying, onAudioPlayed } = options;

  const [isPlaying, setIsPlaying] = useState(false);
  const [chunkDuration, setChunkDuration] = useState(0);

  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const analyserDataRef = useRef<Float32Array<ArrayBuffer> | null>(null);
  const sourceRef = useRef<AudioBufferSourceNode | null>(null);
  const startTimeRef = useRef<number | null>(null);
  const wallStartMsRef = useRef<number | null>(null);
  const durationRef = useRef<number>(0);
  const audioDelayRef = useRef<number>(0);
  const scheduledEndRef = useRef<number>(0);
  const resolveTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const activeTokenRef = useRef<object | null>(null);

  useEffect(() => {
    const context = new AudioContext({ sampleRate: 16000 });
    const analyser = context.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0.25;
    analyser.connect(context.destination);

    audioContextRef.current = context;
    analyserRef.current = analyser;
    analyserDataRef.current = new Float32Array(
      new ArrayBuffer(analyser.fftSize * Float32Array.BYTES_PER_ELEMENT),
    );

    return () => {
      analyser.disconnect();
      context.close();
      if (resolveTimeoutRef.current) {
        clearTimeout(resolveTimeoutRef.current);
      }
    };
  }, []);

  // Call synchronously inside user click handlers so browsers unlock audio
  // playback before async LLM/TTS calls resolve seconds later.
  const unlockAudio = useCallback(() => {
    const context = audioContextRef.current;
    if (context && context.state === "suspended") {
      void context.resume().catch(() => {});
    }
  }, []);

  // Sample-accurate playback clock, safe to call every animation frame.
  // Falls back to wall clock only if the AudioContext is suspended.
  const getCurrentTime = useCallback(() => {
    const context = audioContextRef.current;
    const startTime = startTimeRef.current;
    if (startTime == null) {
      return 0;
    }
    if (context && context.state === "running") {
      return Math.min(
        Math.max(0, context.currentTime - startTime),
        durationRef.current,
      );
    }
    if (wallStartMsRef.current != null) {
      return Math.min(
        Math.max(0, (performance.now() - wallStartMsRef.current) / 1000),
        durationRef.current,
      );
    }
    return 0;
  }, []);

  // Real-time RMS speech amplitude (0..1) read directly from Web Audio,
  // zero React state updates per frame.
  const getAudioLevel = useCallback(() => {
    const analyser = analyserRef.current;
    const data = analyserDataRef.current;
    const context = audioContextRef.current;
    if (!analyser || !data || !context || context.state !== "running") {
      return 0;
    }
    analyser.getFloatTimeDomainData(data);
    let sum = 0;
    for (let i = 0; i < data.length; i++) {
      sum += data[i] * data[i];
    }
    const rms = Math.sqrt(sum / data.length);
    return Math.min(1, rms * 5.2);
  }, []);

  const setAudioDelayMs = useCallback((delayMs: number) => {
    audioDelayRef.current = Math.max(0, delayMs) / 1000;
  }, []);

  const playAudio = useCallback(
    async (base64Audio: string): Promise<void> => {
      const context = audioContextRef.current;
      if (!context) return;

      if (context.state === "suspended") {
        await context.resume().catch(() => {});
      }

      const audioBuffer = base64ToArrayBuffer(base64Audio);
      const buffer = context.createBuffer(1, audioBuffer.byteLength / 2, 16000);
      const dataView = new DataView(audioBuffer);
      const float32Array = buffer.getChannelData(0);

      for (let i = 0; i < float32Array.length; i++) {
        float32Array[i] = dataView.getInt16(i * 2, true) / 32768;
      }

      const source = context.createBufferSource();
      source.buffer = buffer;
      if (analyserRef.current) {
        source.connect(analyserRef.current);
      } else {
        source.connect(context.destination);
      }
      sourceRef.current = source;

      const token = {};
      activeTokenRef.current = token;

      const delay = audioDelayRef.current;
      const now = context.currentTime;
      const audioStart = Math.max(now + delay, scheduledEndRef.current);
      scheduledEndRef.current = audioStart + buffer.duration;

      setChunkDuration(buffer.duration);
      durationRef.current = buffer.duration;
      startTimeRef.current = now;
      wallStartMsRef.current = performance.now();
      setIsPlaying(true);
      onAudioPlaying?.();

      source.start(audioStart);

      return new Promise<void>((resolve) => {
        const finish = () => {
          if (activeTokenRef.current !== token) {
            resolve();
            return;
          }
          if (resolveTimeoutRef.current) {
            clearTimeout(resolveTimeoutRef.current);
            resolveTimeoutRef.current = null;
          }
          activeTokenRef.current = null;
          setIsPlaying(false);
          setChunkDuration(0);
          startTimeRef.current = null;
          wallStartMsRef.current = null;
          durationRef.current = 0;

          onAudioPlayed?.();
          resolve();
        };

        // Safety timer ensures speaking state resets even if a browser keeps
        // AudioContext suspended and never fires source.onended.
        const fallbackMs =
          delay > 0
            ? buffer.duration * 1000
            : (buffer.duration + delay) * 1000 + 250;
        resolveTimeoutRef.current = setTimeout(finish, fallbackMs);

        source.onended = () => {
          if (sourceRef.current === source) {
            sourceRef.current = null;
          }
          if (delay <= 0) {
            finish();
          }
        };
      });
    },
    [onAudioPlaying, onAudioPlayed]
  );

  const stopAudio = useCallback(() => {
    if (resolveTimeoutRef.current) {
      clearTimeout(resolveTimeoutRef.current);
      resolveTimeoutRef.current = null;
    }
    if (sourceRef.current) {
      try {
        sourceRef.current.stop();
      } catch {
        // Source may already have ended.
      }
      sourceRef.current.disconnect();
      sourceRef.current = null;
    }

    activeTokenRef.current = null;
    scheduledEndRef.current = 0;
    setIsPlaying(false);
    setChunkDuration(0);
    startTimeRef.current = null;
    wallStartMsRef.current = null;
    durationRef.current = 0;

    onAudioPlayed?.();
  }, [onAudioPlayed]);

  return {
    playAudio,
    stopAudio,
    unlockAudio,
    isPlaying,
    getCurrentTime,
    getAudioLevel,
    setAudioDelayMs,
    chunkDuration,
  };
};
