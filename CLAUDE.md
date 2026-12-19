# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

Package manager is **Yarn 4** (via Corepack) — use `yarn`, never `npm`.

```bash
yarn install
yarn dev      # next dev (Next 16 — Turbopack is the default)
yarn build
yarn start
yarn lint     # eslint . (flat config: eslint-config-next core-web-vitals + typescript)
```

No test setup exists in this repo.

Type-checking: `yarn tsc --noEmit` (tsconfig has `noEmit: true`, `strict: true`).

## Environment

`.env` at the repo root (see `.env.example`). Note the **typo in the voice ID variable name is load-bearing** — `src/service/eleven-labs/eleven-labs.ts` reads `ELVEN_LABS_VOICE_ID` (missing "E"), not `ELEVEN_LABS_VOICE_ID`:

```
OPENAI_API_KEY=
ELEVEN_LABS_API_KEY=
ELVEN_LABS_VOICE_ID=
ELEVEN_LABS_AGENT_ID=
ELEVEN_LABS_SIGNED_WEBSOCKET_URL=   # used by getAgentWebsocketUrl, absent from .env.example
DECART_API_KEY=                     # server-side only; short-lived client tokens minted via GET /api/decart-token
DECART_MAX_SESSION_SECONDS=         # per-session hard cap baked into the token constraints (default 120)
```

Lip sync runs through `src/service/phoneme-recognizer/` — a wav2vec2 phoneme CTC model (`onnx-community/wav2vec2-lv-60-espeak-cv-ft-ONNX`, q8) via `@huggingface/transformers` in the Node server. First `/api/lip-sync` request per process downloads (~330MB, then disk-cached) and loads the model; warm requests run ~0.06× realtime (a 3s chunk ≈ 250ms). `next.config.ts` marks `@huggingface/transformers`/`onnxruntime-node` as `serverExternalPackages` — removing that breaks the native ONNX binaries. The IPA→viseme mapping lives in `phoneme-recognizer-common.ts` (`phonemeToViseme`, emitting Ready Player Me / Oculus morph-target names like `viseme_PP` directly in cue values); `phoneme-vocab.json` is the vendored model vocab. Rhubarb itself is gone (kept only as an acknowledgment in README.md).

## Architecture

Two independent speech paths converge on one shared audio→viseme→3D pipeline. `SpeechProvider` (`src/providers/speech-provider/`) is the single junction point: it owns both paths, exposes everything through `useSpeech()`, and wraps the whole app in `layout.tsx`.

**Path A — typed text (request/response):** `Chat` → `useSpeech().tts()` → `POST /api/text-to-speech`. That route does two things in one call: `generateObject` (OpenAI `gpt-4o`, Zod schema) returns `{ text, facialExpression, animation }`, then ElevenLabs TTS converts `text` to a PCM stream which is drained to a base64 buffer. Output format is **`pcm_16000`** end to end.

**Path B — live voice (streaming):** `useAgentWebsocketApi()` fetches a signed URL from `GET /api/signed-websocket-url`, then `useAgentConversation` (`src/service/eleven-labs/use-agent-conversation.ts`) opens the ElevenLabs Conversational-AI WebSocket. It streams mic audio up via `voice-stream`, and handles the protocol inline: `ping`→`pong` (delayed by `ping_ms`), `user_transcript`/`agent_response` → chat messages, `interruption` → `stopAudio()`, `audio` → forwarded as chunks. The full ElevenLabs wire protocol is typed in `eleven-labs-common.ts` (`ElevenLabsWebSocketEvent` / `ElevenLabsWebSocketRequest`) — extend those unions when handling new event types.

**Shared pipeline — `useLipSyncManager` (`src/hooks/use-lip-sync-manager.ts`):** the most intricate part of the codebase, and where most lip-sync bugs live. Both paths call `handleAudioChunk({ audioBase64, eventId })`. It maintains two queues:

- `processingQueueRef` — chunks awaiting phonemes. Each chunk fires `POST /api/lip-sync` immediately and stores the *promise*; up to `PARALLEL_PROCESSING_LIMIT` (2) resolve concurrently, so phoneme extraction for chunk N+1 overlaps playback of chunk N.
- `readyQueueRef` — resolved chunks, kept sorted by `sequence` and played **strictly in sequence order** (`lastPlayedSequenceRef + 1`); an out-of-order head stalls playback rather than skipping.

Ordering/reset semantics: a new or `undefined` `eventId` means a new agent turn, which **flushes both queues and resets all sequence counters**. Playback starts when 2+ chunks are ready, or the single-expected-chunk case fires, or `BUFFER_WINDOW_MS` (1000ms) elapses, backstopped by a 500ms first-chunk timeout. Chunks are dropped once `readyQueueRef` hits `MAX_BUFFER_SIZE` (5). The hook is heavily `console.log`-instrumented under the `[LipSync]` prefix — that tracing is the intended way to debug it.

**Playback — `usePcmPlayer`:** raw Web Audio, no `<audio>` element. One `AudioContext({ sampleRate: 16000 })`, manual Int16→Float32 conversion into an `AudioBuffer`. It exposes `getCurrentTime()` — a ref-based, sample-accurate clock read from `AudioContext.currentTime`, meant to be called inside `useFrame` every frame (no React state in the loop). It also exposes `setAudioDelayMs()`: while non-zero, sound is scheduled that far in the future while the viseme clock starts immediately, so the 3D avatar deliberately leads the audio (`MakeItReal` sets `DECART_AUDIO_SYNC_MS` = 300 during streaming so the Decart video, which lags by the round trip, lands in sync with the audio). With no delay `playAudio` resolves on `source.onended`; with a delay it resolves at viseme-clock end and the next chunk's audio is scheduled back-to-back against `scheduledEndRef`, so the delay never inserts inter-chunk silence. That resolution is how the manager sequences chunks.

**Rendering — `Avatar` (`src/components/avatar/avatar.tsx`):** inside `useFrame`, every frame it (1) lerps facial-expression morph targets, (2) computes a weight for every viseme via trapezoid envelopes around each mouth cue (`VISEME_ATTACK` 60ms pre-start anticipation, `VISEME_RELEASE` 80ms decay, smoothstepped) — overlapping envelopes coarticulate, and an active `viseme_PP` (bilabial closure) suppresses competing shapes. Cue values ARE morph-target names (`viseme_*` from the recognizer); `visemeMorphTargets` in `constants/morph-targets.ts` enumerates them. Blinking runs on its own random 1–5s timer, independent of speech.


**"Make It Real" — Decart realtime video (`src/service/decart/`):** optional layer on top of the render. `AvatarStage` (`src/components/avatar-stage/`) splits the screen: 3D avatar canvas left third, `Chat` overlay untouched in the middle, `MakeItReal` panel right third (`z-20`, above the chat overlay so its controls are clickable). `useDecartRealtime` grabs the R3F canvas (via `preserveDrawingBuffer: true` + `querySelector("canvas")`), redraws it each rAF onto an offscreen canvas sized to the model's `width`×`height`, `captureStream()`s that, and opens a Decart Lucy 2.1 WebRTC session (`@decartai/sdk`) with a user-picked reference photo (`initialState.image`) and the `MAKE_IT_REAL_PROMPT` from `decart-common.ts`; the returned `MediaStream` lands in a muted `<video>`. Auth: the browser never sees `DECART_API_KEY` — it fetches a short-lived scoped token from `GET /api/decart-token` (route imports `@/service/decart/decart-common` directly, NOT the barrel, because the barrel re-exports the `"use client"` hook).

3D assets are `public/assets/avatar.glb` (Ready Player Me mesh, `Wolf3D_*` node names) and `public/assets/animations.glb`. The typed GLTF shapes live in `avatar-common.ts`; regenerate with `gltfjsx` if a model is swapped. `useAvatarModel` clones the scene via `SkeletonUtils.clone` so morph influences aren't shared across instances.

## Conventions

- **Folder-per-unit with barrel exports.** Every component/service/api folder holds `<name>.tsx` (implementation), `<name>-common.ts` (types/props only), and `index.ts` (re-exports). Follow this when adding anything; import from the folder, not the file.
- **`src/api/` vs `src/service/`.** `src/api/<name>-api/` = client-side hooks calling this app's own route handlers, built on the generic `useQuery`/`useMutation` SWR wrappers in `src/hooks/`, with request/response types in `<name>-api-common.ts`. `src/service/<vendor>/` = third-party integration (server SDK calls and vendor-protocol hooks).
- **Route handlers live under `src/app/(backend)/api/`** — the `(backend)` route group keeps them out of the page tree. `POST /api/chat` is an intentional no-op placeholder that exists only to satisfy the Vercel AI SDK's `useChat`; the real generation happens in `/api/text-to-speech`.
- **Components are `FC<Props>` with props destructured in the body** (`const { x } = props`), not in the parameter list. Client components carry `"use client"`.
- Path alias `@/*` → `./src/*`. shadcn/ui (new-york, stone base) in `src/components/ui/`; utils alias is `@/utils`, not `@/lib/utils`.
- The Leva debug panel is wired into `Avatar` — `useControls` exposes animation/expression pickers plus a `setupMode` toggle that hands manual sliders for every morph target (and short-circuits the automatic expression lerping while on).

## Known dead code

`src/utils/base64-to-buffer.ts` exports `base64ToPCMArrayBuffer` and **nothing imports it** — `usePcmPlayer` kept its own private, functionally identical `base64ToArrayBuffer`. Looks like an unfinished extraction. Either wire the shared util into `usePcmPlayer` or delete the file; don't assume it's in use.

## Cross-cutting gotcha

The three enum-ish sets — facial expressions, avatar animations, and morph targets — are declared in **multiple places that must stay in sync**: the `system` prompt string and Zod schema in `/api/text-to-speech/route.ts`, `TTSApiResponse` in `src/api/tts-api/tts-api-common.ts`, `FacialExpression` in `src/constants/facial-expressions.ts`, and `AvatarAnimationType` in `src/components/avatar/avatar-common.ts`. They already diverge — e.g. `TalkingTwo` and `HappyIdle` are valid `AvatarAnimationType`s and `TalkingTwo` is what `useLipSyncManager` actually sets during playback, yet neither is offered to the model; `crazy` exists as a `FacialExpression` but isn't in the route's enum. Update every site when changing any of them.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
