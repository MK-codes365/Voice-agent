# Single-container deployment for Hugging Face Spaces (Free CPU Basic: 2 vCPU / 16 GB RAM)
# Runs Ollama (qwen2.5:1.5b) + Kokoro-82M + Whisper + wav2vec2 + Next.js 16 on port 7860.
FROM node:22-bookworm-slim

ENV DEBIAN_FRONTEND=noninteractive \
    NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=7860 \
    HOME=/home/node \
    OLLAMA_HOST=127.0.0.1:11434 \
    OLLAMA_BASE_URL=http://127.0.0.1:11434 \
    OLLAMA_MODEL=qwen2.5:1.5b \
    OLLAMA_DEBRIEF_MODEL=qwen2.5:1.5b \
    OLLAMA_MODELS=/home/node/.ollama/models \
    HF_HOME=/home/node/.cache/huggingface \
    XDG_CACHE_HOME=/home/node/.cache \
    WHISPER_MODEL_ID=onnx-community/whisper-base.en \
    KOKORO_VOICE=bm_daniel \
    ONNX_THREADS=2

# System libs required by Ollama installer and onnxruntime-node (glibc Linux).
RUN apt-get update && apt-get install -y --no-install-recommends \
      ca-certificates \
      curl \
      libgomp1 \
      libstdc++6 \
      zstd \
    && curl -fsSL https://ollama.com/install.sh | sh \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Enable Yarn 4 via Corepack (matches package.json "packageManager": "yarn@4.4.0").
RUN corepack enable && corepack prepare yarn@4.4.0 --activate

# Install dependencies first for better layer caching.
COPY package.json yarn.lock .yarnrc.yml ./
RUN yarn install --immutable

# Copy source code and build production Next.js bundle.
COPY . .
RUN sed -i 's/\r$//' scripts/start-hf.sh \
    && chmod +x scripts/start-hf.sh \
    && yarn build

# Hugging Face Spaces runs containers as UID 1000 (`node` already has UID 1000).
RUN mkdir -p /home/node/.ollama/models /home/node/.cache/huggingface /app/.cache/kokoro-voices \
    && chown -R node:node /app /home/node

USER node

EXPOSE 7860

CMD ["/app/scripts/start-hf.sh"]
