import { useState, useRef, useCallback, useEffect } from "react";
import { Phoneme } from "@/service/phoneme-recognizer/phoneme-recognizer-common";
import { AvatarAnimationType } from "@/components/avatar";
import { FacialExpression } from "@/constants/facial-expressions";
import { usePcmPlayer } from "./use-pcm-player";

type PlaybackItem = {
  audioBase64: string;
  mouthCuesPromise: Promise<Phoneme>;
  facialExpression?: FacialExpression;
  animation?: AvatarAnimationType;
  immediate?: boolean;
  sequence: number;
  timestamp: number;
};

type ProcessedItem = {
  audioBase64: string;
  mouthCues: Phoneme;
  facialExpression?: FacialExpression;
  animation?: AvatarAnimationType;
  immediate?: boolean;
  sequence: number;
  timestamp: number;
};

type HandleAudioChunkOptions = {
  eventId?: number;
  audioBase64: string;
  /** Optional pre-computed lip-sync cues to skip a redundant /api/lip-sync round trip. */
  mouthCues?: Phoneme;
  facialExpression?: FacialExpression;
  animation?: AvatarAnimationType;
  /** Start playback immediately on chunk 0 instead of waiting for a second chunk. */
  immediate?: boolean;
};

const BUFFER_WINDOW_MS = 300;
const FIRST_CHUNK_TIMEOUT_MS = 150;
const MAX_BUFFER_SIZE = 12;
const PARALLEL_PROCESSING_LIMIT = 2;

export function useLipSyncManager() {
  const processingQueueRef = useRef<PlaybackItem[]>([]);
  const readyQueueRef = useRef<ProcessedItem[]>([]);
  const isPlayingRef = useRef<boolean>(false);
  const firstChunkTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const isFirstChunkRef = useRef<boolean>(true);
  const currentEventIdRef = useRef<number | undefined>(undefined);
  const sequenceRef = useRef<number>(0);
  const lastPlayedSequenceRef = useRef<number>(-1);
  const activeProcessesRef = useRef<number>(0);
  const expectedChunksRef = useRef<number>(0);

  const [isSpeaking, setIsSpeaking] = useState(false);
  const [phonemes, setPhonemes] = useState<Phoneme>();
  const [animation, setAnimation] = useState<AvatarAnimationType>("Idle");
  const [facialExpression, setFacialExpression] =
    useState<FacialExpression>("default");

  const maybeStartNextPlaybackRef = useRef<() => void>(() => {});
  const processNextChunkRef = useRef<() => void>(() => {});

  const {
    playAudio,
    stopAudio,
    unlockAudio,
    getCurrentTime,
    getAudioLevel,
    setAudioDelayMs,
  } = usePcmPlayer({
    onAudioPlayed: () => {
      setFacialExpression("default");
      setPhonemes(undefined);
      setAnimation("Idle");
      setIsSpeaking(false);
      isPlayingRef.current = false;

      if (readyQueueRef.current.length > 0) {
        maybeStartNextPlaybackRef.current();
      }
    },
    onAudioPlaying: () => {
      setIsSpeaking(true);
    },
  });

  const resetQueues = useCallback(() => {
    processingQueueRef.current = [];
    readyQueueRef.current = [];
    if (firstChunkTimeoutRef.current) {
      clearTimeout(firstChunkTimeoutRef.current);
      firstChunkTimeoutRef.current = null;
    }
    isFirstChunkRef.current = true;
    sequenceRef.current = 0;
    lastPlayedSequenceRef.current = -1;
    activeProcessesRef.current = 0;
    expectedChunksRef.current = 0;
  }, []);

  const stopSpeaking = useCallback(() => {
    resetQueues();
    currentEventIdRef.current = undefined;
    isPlayingRef.current = false;
    stopAudio();
  }, [resetQueues, stopAudio]);

  const processChunk = useCallback(async (item: PlaybackItem) => {
    try {
      const mouthCues = await item.mouthCuesPromise;
      readyQueueRef.current.push({
        audioBase64: item.audioBase64,
        mouthCues,
        facialExpression: item.facialExpression,
        animation: item.animation,
        immediate: item.immediate,
        sequence: item.sequence,
        timestamp: item.timestamp,
      });

      readyQueueRef.current.sort((a, b) => a.sequence - b.sequence);

      const now = Date.now();
      const oldestChunk = readyQueueRef.current[0];
      const timeSinceOldest = now - oldestChunk.timestamp;

      if (
        item.immediate ||
        (readyQueueRef.current.length === 1 &&
          expectedChunksRef.current === 1) ||
        readyQueueRef.current.length >= 2 ||
        timeSinceOldest >= BUFFER_WINDOW_MS
      ) {
        if (firstChunkTimeoutRef.current) {
          clearTimeout(firstChunkTimeoutRef.current);
          firstChunkTimeoutRef.current = null;
        }
        maybeStartNextPlaybackRef.current();
      }
    } catch (error) {
      console.error("[LipSync] Error processing chunk:", error);
    } finally {
      activeProcessesRef.current = Math.max(0, activeProcessesRef.current - 1);
      if (
        processingQueueRef.current.length > 0 &&
        activeProcessesRef.current < PARALLEL_PROCESSING_LIMIT
      ) {
        processNextChunkRef.current();
      }
    }
  }, []);

  const processNextChunk = useCallback(async () => {
    if (
      processingQueueRef.current.length === 0 ||
      activeProcessesRef.current >= PARALLEL_PROCESSING_LIMIT
    ) {
      return;
    }

    const nextItem = processingQueueRef.current.shift()!;
    activeProcessesRef.current++;

    if (isFirstChunkRef.current) {
      isFirstChunkRef.current = false;
      firstChunkTimeoutRef.current = setTimeout(() => {
        if (readyQueueRef.current.length === 1) {
          maybeStartNextPlaybackRef.current();
        }
      }, FIRST_CHUNK_TIMEOUT_MS);
    }

    processChunk(nextItem);
  }, [processChunk]);

  const maybeStartNextPlayback = useCallback(async () => {
    if (isPlayingRef.current || readyQueueRef.current.length === 0) {
      return;
    }

    const nextItem = readyQueueRef.current[0];
    if (nextItem.sequence !== lastPlayedSequenceRef.current + 1) {
      if (!isPlayingRef.current && processingQueueRef.current.length > 0) {
        processNextChunk();
      }
      return;
    }

    isPlayingRef.current = true;

    try {
      const { audioBase64, mouthCues, facialExpression: nextExpr, animation: nextAnim, sequence } =
        readyQueueRef.current.shift()!;
      lastPlayedSequenceRef.current = sequence;

      setFacialExpression(nextExpr ?? "default");
      setPhonemes(mouthCues);
      setAnimation(nextAnim ?? "TalkingTwo");

      if (
        processingQueueRef.current.length > 0 &&
        activeProcessesRef.current < PARALLEL_PROCESSING_LIMIT
      ) {
        processNextChunk();
      }

      await playAudio(audioBase64);
    } catch (error) {
      console.error("[LipSync] Error playing audio:", error);
      isPlayingRef.current = false;
      setIsSpeaking(false);
    }
  }, [playAudio, processNextChunk]);

  useEffect(() => {
    maybeStartNextPlaybackRef.current = maybeStartNextPlayback;
    processNextChunkRef.current = processNextChunk;
  }, [maybeStartNextPlayback, processNextChunk]);

  const handleAudioChunk = useCallback(
    (options: HandleAudioChunkOptions) => {
      const {
        eventId,
        audioBase64,
        mouthCues,
        facialExpression: nextExpr,
        animation: nextAnim,
        immediate,
      } = options;

      if (eventId === undefined || eventId !== currentEventIdRef.current) {
        resetQueues();
        currentEventIdRef.current = eventId;
      }

      if (readyQueueRef.current.length >= MAX_BUFFER_SIZE) {
        console.warn("[LipSync] Buffer full, dropping chunk");
        return;
      }

      expectedChunksRef.current++;

      const mouthCuesPromise = mouthCues
        ? Promise.resolve(mouthCues)
        : fetch("/api/lip-sync", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ audioPayload: audioBase64 }),
          })
            .then((res) => res.json())
            .then((data) => data.mouthCues as Phoneme);

      processingQueueRef.current.push({
        audioBase64,
        mouthCuesPromise,
        facialExpression: nextExpr,
        animation: nextAnim,
        immediate: immediate ?? Boolean(mouthCues),
        sequence: sequenceRef.current++,
        timestamp: Date.now(),
      });

      if (activeProcessesRef.current < PARALLEL_PROCESSING_LIMIT) {
        processNextChunk();
      }
    },
    [processNextChunk, resetQueues],
  );

  return {
    handleAudioChunk,
    stopSpeaking,
    unlockAudio,
    phonemes,
    facialExpression,
    animation,
    setFacialExpression,
    setAnimation,
    isSpeaking,
    getCurrentTime,
    getAudioLevel,
    setAudioDelayMs,
  };
}
