# Deploy Daniel on Hugging Face Spaces (Free 24/7 Docker Hosting)

This runs the **entire open-source stack** (Next.js 16 + Ollama `qwen2.5:1.5b` + Kokoro-82M + Whisper + wav2vec2) inside one free Hugging Face **Docker Space** (`2 vCPU / 16 GB RAM / 50 GB disk`), giving you a permanent public **HTTPS** URL so microphone access (`getUserMedia`) works for anyone.

## Important Space Trade-offs (CPU-Only Free Tier)
- First boot downloads `qwen2.5:1.5b` (~986 MB) and the 3 ONNX models (~950 MB) once into the container.
- Responses on 2 free vCPUs take roughly **6–15s per turn** (slower than a local RTX 3050 at ~1.2s).
- Free Spaces go to sleep after inactivity and wake up automatically on the next visit.

## Step-by-Step Deployment

### 1. Create a New Space on Hugging Face
1. Sign in at [https://huggingface.co/new-space](https://huggingface.co/new-space).
2. Choose:
   - **Space name:** `voice-agent` (or any name you like)
   - **License:** `MIT`
   - **SDK:** **Docker** → **Blank**
   - **Hardware:** **CPU basic · 2 vCPU · 16 GB · FREE**
   - **Visibility:** Public (so friends can open it without logging in)
3. Click **Create Space**.

### 2. Push This Repo to Your Space
Hugging Face Spaces reads its configuration from YAML frontmatter at the top of the **Space's `README.md`**.

Clone the empty Space repo (or add it as a `space` remote):
```bash
git remote add space https://huggingface.co/spaces/<YOUR_HF_USERNAME>/voice-agent
```

Make sure the top of the `README.md` pushed to the Space starts with:
```yaml
---
title: Daniel Voice Avatar Agent
emoji: 🎙️
colorFrom: green
colorTo: indigo
sdk: docker
app_port: 7860
---
```

Then push:
```bash
git push space main
```
*(When prompted for a password, paste a Hugging Face **Access Token** with `Write` scope from [https://huggingface.co/settings/tokens](https://huggingface.co/settings/tokens).)*

### 3. Wait for the Container Build
Open the **Logs** tab on your Space page:
- **Build phase** installs Ollama, dependencies, and compiles Next.js (~5–8 min first time).
- **Container phase** starts Ollama, pulls `qwen2.5:1.5b`, and launches Next.js on port `7860`.
- When logs print `Launching Daniel Voice Avatar Agent on 0.0.0.0:7860`, open your Space URL!

### 4. Optional Space Variables (Settings → Variables)
| Variable | Default in `Dockerfile` | Notes |
| :--- | :--- | :--- |
| `OLLAMA_MODEL` | `qwen2.5:1.5b` | Keep `1.5b` on free CPU Spaces for best speed |
| `OLLAMA_DEBRIEF_MODEL` | `qwen2.5:1.5b` | Set `qwen2.5:3b` only if you upgrade hardware |
| `WHISPER_MODEL_ID` | `onnx-community/whisper-base.en` | Set `onnx-community/whisper-tiny.en` for faster CPU STT |
| `KOKORO_VOICE` | `bm_daniel` | Alternatives: `bm_george`, `am_michael`, `am_adam` |
| `ONNX_THREADS` | `2` | Matches the free 2-vCPU tier |
