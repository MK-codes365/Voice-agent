<p align="center">
  <img src="./docs/hero-banner.svg" alt="Daniel — Voice Avatar Agent" width="100%" />
</p>

<p align="center">
  <a href="https://www.youtube.com/watch?v=gZU-UKFnhhA" title="Watch Demo Video on YouTube"><img alt="Demo Video" src="https://img.shields.io/badge/Demo%20Video-YouTube-FF0000?style=for-the-badge&logo=youtube&logoColor=white"/></a>
  <a href="https://nextjs.org/" title="Next.js 16 — App Router & Streaming API"><img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16.3-000000?style=for-the-badge&logo=nextdotjs&logoColor=white"/></a>
  <a href="https://react.dev/" title="React 19"><img alt="React 19" src="https://img.shields.io/badge/React-19.2-20232A?style=for-the-badge&logo=react&logoColor=61DAFB"/></a>
  <a href="https://www.typescriptlang.org/" title="TypeScript 5"><img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white"/></a>
  <a href="https://threejs.org/" title="Three.js & React Three Fiber"><img alt="Three.js" src="https://img.shields.io/badge/Three.js-R3F-000000?style=for-the-badge&logo=threedotjs&logoColor=white"/></a>
  <a href="https://ollama.com/" title="Ollama Local LLM Runtime"><img alt="Ollama" src="https://img.shields.io/badge/Ollama-Local%20GPU-111827?style=for-the-badge&logo=ollama&logoColor=white"/></a>
  <a href="https://huggingface.co/docs/transformers.js" title="Hugging Face Transformers.js v4"><img alt="Transformers.js" src="https://img.shields.io/badge/Transformers.js-v4.2-FFD21E?style=for-the-badge&logo=huggingface&logoColor=000"/></a>
  <a href="./LICENSE.md" title="MIT License"><img alt="MIT License" src="https://img.shields.io/badge/License-MIT-10B981?style=for-the-badge"/></a>
</p>

> Built on top of [`danieloquelis/chat-avatar-ai`](https://github.com/danieloquelis/chat-avatar-ai) and re-engineered into **Daniel** — a real-time, talking-avatar **Software Tech + HR Interviewer** running **100% locally with free, open-source models and zero API keys**.

---

## Why Seeing a Face Matters (vs. Voice-Only or Chat)

- **Chat** lets you pause, edit, and hide hesitation.
- **Voice-only** makes silence feel like lag.
- **A talking face** brings real social pressure and silent cues — a composed `default` poker face, `skeptical` brow furrow, `thinking` pause, `concerned` frown, `ThoughtfulHeadShake`, or a rare earned `impressed` smile tell you mid-answer whether you're winning the room or losing it.

---

## Animated Tech Stack

<p align="center">
  <img src="./docs/tech-stack.svg" alt="Animated Tech Stack Icons" width="100%" />
</p>

<p align="center">
  <a href="https://skillicons.dev" title="Core Web Stack: Next.js, React, TypeScript, Three.js, Tailwind CSS, Node.js, Yarn">
    <img src="https://skillicons.dev/icons?i=nextjs,react,ts,threejs,tailwind,nodejs,yarn&theme=dark" alt="Core stack icons" />
  </a>
</p>

> **Note:** GitHub sanitizes inline `<style>` / CSS `:hover` animations in READMEs, so hover tooltips (`title`), clickable badges, and the animated SVGs in [`docs/`](./docs) provide GitHub-compatible motion.

---

## Architecture (Compact)

```mermaid
flowchart LR
  Mic["Mic (Web Audio VAD + Barge-In)"] --> Whisper["Whisper STT (fp32 ONNX)"]
  Whisper --> Ollama["Ollama (Qwen 2.5 JSON Stream)"]
  Ollama -->|"META ~0.5s"| Face["Expressions + Animations"]
  Ollama -->|"Sentence 1, 2..."| Kokoro["Kokoro-82M TTS (fp32)"]
  Kokoro -->|"16kHz PCM"| W2V["wav2vec2 Lip Sync (q8)"]
  Kokoro --> Player["Web Audio + RMS Jaw"]
  W2V --> Avatar["3D Avatar (Three.js / R3F)"]
  Player --> Avatar
  Face --> Avatar
```

1. **Browser Web Audio VAD** captures mic speech locally (no cloud Web Speech API) and triggers instant **barge-in** cancellation if you speak while Daniel talks.
2. **Grammar-constrained JSON streaming** puts `facialExpression`, `animation`, and `stageNote` *before* `text`, so Daniel's face reacts in **~`0.5s`**, then starts speaking Sentence 1 at **~`1.17–1.42s`** while Sentence 2 synthesizes in parallel.
3. **Real-time lip sync** combines `wav2vec2` phoneme visemes (`90 ms` minimum hold + coarticulation) with a live Web Audio `AnalyserNode` amplitude envelope driving `jawOpen` / `mouthOpen`.

---

## All Open-Source Models Used

Model weights are **not committed to Git** (they exceed GitHub's 100 MB file limit). Everything downloads once from Hugging Face or Ollama and caches locally on disk.

| Stage | Model | Precision / Config | License | Size (approx.) | Source |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **LLM (Default / Balanced)** | `qwen2.5:3b` | Ollama GPU (`num_ctx: 2048`) | Apache 2.0 | ~1.9 GB | [Ollama Library](https://ollama.com/library/qwen2.5) |
| **LLM (Fast Toggle)** | `qwen2.5:1.5b` | Ollama GPU (`num_ctx: 2048`) | Apache 2.0 | ~986 MB | [Ollama Library](https://ollama.com/library/qwen2.5) |
| **STT (Listen)** | [`onnx-community/whisper-base.en`](https://huggingface.co/onnx-community/whisper-base.en) | `fp32`, 6 CPU threads *(optional `whisper-tiny.en`)* | MIT | ~290 MB | Hugging Face (auto-cached) |
| **TTS (Speak)** | [`onnx-community/Kokoro-82M-v1.0-ONNX`](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX) | `fp32`, 6 CPU threads, voice `bm_daniel`, `speed: 1.06` | Apache 2.0 | ~325 MB | Hugging Face (auto-cached) |
| **Lip Sync (Visemes)** | [`onnx-community/wav2vec2-lv-60-espeak-cv-ft-ONNX`](https://huggingface.co/onnx-community/wav2vec2-lv-60-espeak-cv-ft-ONNX) | `q8`, 6 CPU threads, 20 ms CTC frames | Apache 2.0 | ~330 MB | Hugging Face (auto-cached) |
| **3D Avatar Assets** | `avatar.glb` + `animations.glb` | Ready Player Me GLB (69 morph targets, 11 clips) | — | ~5.4 MB | Included in [`public/assets/`](./public/assets) |

---

## Full Tech Stack Breakdown

### Frontend & 3D
- **[Next.js 16.3](https://nextjs.org/)** (App Router, API routes, streaming NDJSON)
- **[React 19.2](https://react.dev/)** + **[TypeScript 5](https://www.typescriptlang.org/)** (`strict: true`)
- **[Three.js](https://threejs.org/)**, **[@react-three/fiber](https://github.com/pmndrs/react-three-fiber)**, **[@react-three/drei](https://github.com/pmndrs/drei)**
- **[Tailwind CSS 4](https://tailwindcss.com/)**, **shadcn/ui** (`Radix UI`, `lucide-react`, `clsx`, `tailwind-merge`, `class-variance-authority`, `tailwindcss-animate`, `tailwind-scrollbar`)
- **[Leva](https://github.com/pmndrs/leva)** (real-time 3D expression & morph-target debug controls)
- **Web Audio API** (`AudioContext`, `AnalyserNode`, RMS VAD, barge-in interruption, sample-accurate playback clock)

### Local AI Runtime & Backend
- **[Ollama](https://ollama.com/)** (`qwen2.5:3b` & `qwen2.5:1.5b` local inference with grammar-constrained JSON streaming)
- **[@huggingface/transformers v4.2](https://huggingface.co/docs/transformers.js)** + **`onnxruntime-node`** (in-process ONNX inference for Kokoro, Whisper, and wav2vec2 — no Python sidecar required)
- **[phonemizer](https://www.npmjs.com/package/phonemizer)** (bundled WASM `eSpeak-NG` G2P for Kokoro-82M)
- **[Zod](https://zod.dev/)** (schema validation for replies and post-interview scorecards)
- **Yarn 4** via Corepack + cross-platform launcher [`scripts/run-next.cjs`](./scripts/run-next.cjs) (auto-handles Windows FAT32 `readlink` / `--webpack`)

---

## Measured Latency (Laptop: i5-11400H + RTX 3050 4 GB VRAM)

| Metric | Unoptimized (`q8` + full wait) | Optimized (`fp32` + streaming) |
| :--- | :--- | :--- |
| **Kokoro-82M TTS (3.7s clip)** | `4,535 ms` (`q8`) | **`1,075 ms`** (`fp32`, 6 threads — **4.2× faster**) |
| **Whisper STT (4.95s clip)** | `1,074 ms` (`q8`) | **`809–854 ms`** (`fp32`, 6 threads) *(or **`557 ms`** with `whisper-tiny.en`)* |
| **wav2vec2 Lip Sync (4.95s clip)** | `621 ms` | **`327–530 ms`** (`q8`, 6 threads) |
| **Face Reaction (`META`)** | `6,916 ms` | **`468 ms`** (`1.5B`) / **`619 ms`** (`3B`) |
| **First Spoken Audio (`CHUNK #0`)** | `6,916 ms` | **`1,170 ms`** (`1.5B`) / **`1,418 ms`** (`3B`) |
| **Voice Turn-End Silence Cutoff** | `1,450 ms` | **`900 ms`** |

---

## Run Locally (Reviewer Setup — Zero API Keys)

Everything runs locally with **no `.env` file and no API keys required**.

### Prerequisites
- **Node.js v20+** *(tested on v22)* — [nodejs.org](https://nodejs.org/)
- **Git** — [git-scm.com](https://git-scm.com/)
- **Ollama** — [ollama.com](https://ollama.com/)
- **Browser:** Chrome or Edge *(headphones recommended so Daniel doesn't hear his own audio)*
- **Disk & Hardware:** ~4.5 GB free disk; 16 GB RAM + 4 GB VRAM GPU recommended (~1.2–1.4s replies)

### 1. Pull the Local LLM in Ollama
```bash
ollama pull qwen2.5:3b      # required (default Balanced + Debrief)
ollama pull qwen2.5:1.5b    # optional (enables Fast 1.5B toggle)
```
*(If Ollama isn't already running in the background, start it with `ollama serve`.)*

### 2. Clone & Install
```bash
git clone https://github.com/MK-codes365/Voice-agent.git
cd Voice-agent
corepack enable
corepack yarn install
```
*(If `yarn` is not recognized, prefix commands with `corepack`, e.g., `corepack yarn install`.)*

### 3. Build & Run
```bash
# Production mode (fastest, recommended)
corepack yarn build
corepack yarn start

# Or dev mode (hot reload)
corepack yarn dev
```

Open **[http://localhost:3000](http://localhost:3000)** in Chrome or Edge. On the first load, the server automatically downloads and caches the 3 local ONNX models (~950 MB total: Whisper, Kokoro-82M, wav2vec2).

### 4. Try It
1. Wait until **"All local models ready"** turns green *(click refresh if it briefly shows checking during first warmup)*.
2. Pick a preset (e.g., **Full-Stack SWE**), put on **headphones**, and click **Start Live Voice Interview** *(or **Start with Typed Answers** — Daniel still speaks aloud)*.
3. **Shortcuts:** **`Space`** = toggle mic / send answer, **`Esc`** = interrupt Daniel.
4. Click **End Interview** anytime for the **Debrief Scorecard** (with `Copy` and `.txt` download).

### Quick Troubleshooting
- **Ollama shows not ready:** Run `ollama serve` and confirm `ollama list` shows `qwen2.5:3b`.
- **First turn takes 10–20s:** One-time ONNX download + Ollama cold load; later turns take ~1.2–1.4s on GPU.
- **Daniel interrupts himself:** Speakers are feeding back into the mic — use headphones.
- **Mic blocked:** Open via `http://localhost:3000` (or HTTPS via `scripts/share.ps1`) and allow mic access.
- **Windows FAT32 drive (`EISDIR` / Turbopack error):** Handled automatically by [`scripts/run-next.cjs`](./scripts/run-next.cjs).

### Share Live Public HTTPS Link (Free — No Account)
To let someone else try Daniel on their laptop or phone (HTTPS is required for browser microphone access) while keeping full RTX 3050 GPU speed:

```bash
# Install once
winget install --id Cloudflare.cloudflared -e

# In a second terminal (while `corepack yarn start` is running)
powershell -ExecutionPolicy Bypass -File scripts/share.ps1
```

Cloudflare prints a live **`https://....trycloudflare.com`** link you can share immediately (stays online as long as your laptop is running).

### Optional `.env` Overrides
See [`.env.example`](./.env.example) to override:
- `OLLAMA_MODEL` / `OLLAMA_DEBRIEF_MODEL` / `OLLAMA_BASE_URL`
- `WHISPER_MODEL_ID` (e.g. `onnx-community/whisper-tiny.en` for faster STT)
- `KOKORO_VOICE` (e.g. `bm_daniel`, `bm_george`, `am_michael`, `am_adam`)

---

## Features

- **Real-time voice + barge-in:** Speak naturally; interrupting Daniel cancels the active stream and silences audio immediately.
- **Dynamic interviewer expressions & animations:** `default`, `thinking`, `skeptical`, `impressed`, `concerned`, `surprised`, and `smile` synced with body animations and stage notes.
- **Structured interview flow:** `Introduction` → `HR Warm-Up` → `Technical Deep-Dive` → `HR Behavioral` → `Wrap-Up`.
- **Always-accessible End Interview:** End mid-turn anytime (top header or bottom bar) for a structured **Debrief Scorecard** (`Overall`, `Tech`, `Communication`, `HR`, hire verdict, strengths, improvements, copyable transcript).

---

## Acknowledgments & License

- Inspired by [`danieloquelis/chat-avatar-ai`](https://github.com/danieloquelis/chat-avatar-ai) and [`asanchezyali/talking-avatar-with-ai`](https://github.com/asanchezyali/talking-avatar-with-ai).
- Released under the **MIT License** — see [`LICENSE.md`](./LICENSE.md).
