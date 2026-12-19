"use client";

import { ChangeEvent, FC, useEffect, useRef, useState } from "react";
import { imageFileToJpeg } from "@/utils/image-file-to-jpeg";
import { ImagePlus, Loader2, Sparkles, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DECART_AUDIO_SYNC_FALLBACK_MS,
  useDecartRealtime,
} from "@/service/decart";
import { useSpeech } from "@/providers/speech-provider";
import { MakeItRealProps } from "./make-it-real-common";

const formatSeconds = (seconds: number) => {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return `${minutes}:${rest.toString().padStart(2, "0")}`;
};

export const MakeItReal: FC<MakeItRealProps> = (props) => {
  const { getSourceCanvas } = props;
  const {
    status,
    error,
    remoteStream,
    latencyMs,
    elapsedSeconds,
    maxSessionSeconds,
    stopReason,
    start,
    stop,
  } = useDecartRealtime();

  const [photo, setPhoto] = useState<Blob | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const isActive = status === "connecting" || status === "streaming";
  const { setAudioDelayMs } = useSpeech();

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.srcObject = remoteStream;
    }
  }, [remoteStream]);

  // While streaming, delay local audio so it syncs with the Decart video
  // (which lags the 3D avatar by the WebRTC + inference round trip). The
  // delay tracks the SDK's measured glass-to-glass latency once available.
  useEffect(() => {
    setAudioDelayMs(
      status === "streaming"
        ? (latencyMs ?? DECART_AUDIO_SYNC_FALLBACK_MS)
        : 0,
    );
    return () => setAudioDelayMs(0);
  }, [status, latencyMs, setAudioDelayMs]);

  useEffect(() => {
    return () => {
      if (photoPreviewUrl) {
        URL.revokeObjectURL(photoPreviewUrl);
      }
    };
  }, [photoPreviewUrl]);

  const onPhotoSelected = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) {
      return;
    }
    try {
      const jpeg = await imageFileToJpeg(file);
      setPhoto(jpeg);
      setPhotoPreviewUrl(URL.createObjectURL(jpeg));
      setPhotoError(null);
    } catch (e) {
      console.error("[MakeItReal]", "Could not decode picked image", e);
      setPhotoError("Couldn't read that image — try a JPG or PNG.");
    }
  };

  const onToggle = async () => {
    if (isActive) {
      stop();
      return;
    }

    const sourceCanvas = getSourceCanvas();
    if (!sourceCanvas || !photo) {
      return;
    }
    await start({ sourceCanvas, referenceImage: photo });
  };

  return (
    <div className="relative h-full w-full bg-neutral-900">
      <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`absolute inset-0 h-full w-full object-contain ${
            status === "streaming" ? "opacity-100" : "opacity-0"
          }`}
        />

        {status === "streaming" && (
          <div className="absolute left-3 top-3 flex items-center gap-2 rounded-full bg-black/60 px-3 py-1 text-xs font-medium text-white">
            <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
            LIVE {formatSeconds(elapsedSeconds)}
            {maxSessionSeconds
              ? ` / ${formatSeconds(maxSessionSeconds)}`
              : null}
            {latencyMs != null && (
              <span className="text-white/60">· {latencyMs}ms</span>
            )}
          </div>
        )}

        {status !== "streaming" && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center text-sm text-white/70">
            {status === "connecting" ? (
              <>
                <Loader2 className="h-6 w-6 animate-spin" />
                <span>Connecting to Decart...</span>
              </>
            ) : status === "error" ? (
              <span className="text-red-400">{error}</span>
            ) : (
              <>
                <span>
                  Pick a photo and press &quot;Make It Real&quot; to see the
                  avatar as a real person.
                </span>
                {stopReason && (
                  <span className="text-amber-400">{stopReason}</span>
                )}
                <span className="text-xs text-white/40">
                  Streaming uses Decart credits — sessions auto-stop
                  {maxSessionSeconds
                    ? ` after ${formatSeconds(maxSessionSeconds)}`
                    : " at the server-side cap"}
                  .
                </span>
              </>
            )}
          </div>
        )}

      <div className="absolute bottom-4 right-4 flex items-center gap-2">
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={onPhotoSelected}
        />

        {photoError && (
          <span className="rounded-md bg-black/60 px-2 py-1 text-xs text-red-400">
            {photoError}
          </span>
        )}
        <Button
          type="button"
          variant="outline"
          className="bg-background/60 backdrop-blur-md"
          onClick={() => fileInputRef.current?.click()}
          disabled={isActive}
        >
          <ImagePlus className="h-5 w-5" />
          {photo ? "Change photo" : "Pick photo"}
        </Button>

        {photoPreviewUrl && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={photoPreviewUrl}
            alt="Reference"
            className="h-9 w-9 rounded-md border object-cover"
          />
        )}

        <Button
          type="button"
          variant={isActive ? "destructive" : "default"}
          className="ml-auto"
          onClick={onToggle}
          disabled={!isActive && !photo}
        >
          {isActive ? (
            <>
              <Square className="h-5 w-5" />
              Stop
            </>
          ) : (
            <>
              <Sparkles className="h-5 w-5" />
              Make It Real
            </>
          )}
        </Button>
      </div>
    </div>
  );
};
