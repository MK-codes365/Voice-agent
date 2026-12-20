#!/usr/bin/env bash
set -euo pipefail

MODEL="${OLLAMA_MODEL:-qwen2.5:1.5b}"
DEBRIEF_MODEL="${OLLAMA_DEBRIEF_MODEL:-$MODEL}"
PORT="${PORT:-7860}"
OLLAMA_URL="${OLLAMA_BASE_URL:-http://127.0.0.1:11434}"

echo "[start-hf] Starting local Ollama daemon..."
ollama serve > /tmp/ollama.log 2>&1 &
OLLAMA_PID=$!

cleanup() {
  echo "[start-hf] Shutting down Ollama (pid ${OLLAMA_PID})..."
  kill "${OLLAMA_PID}" 2>/dev/null || true
}
trap cleanup EXIT INT TERM

echo "[start-hf] Waiting for Ollama API at ${OLLAMA_URL}..."
for i in $(seq 1 60); do
  if curl -sf "${OLLAMA_URL}/api/tags" > /dev/null 2>&1; then
    echo "[start-hf] Ollama is ready."
    break
  fi
  if [ "$i" -eq 60 ]; then
    echo "[start-hf] ERROR: Ollama did not become ready in time."
    cat /tmp/ollama.log || true
    exit 1
  fi
  sleep 1
done

ensure_model() {
  local target="$1"
  if ollama list | awk 'NR>1 {print $1}' | grep -Fxq "${target}"; then
    echo "[start-hf] Model ${target} is already cached."
  else
    echo "[start-hf] Pulling ${target}..."
    ollama pull "${target}"
  fi
}

ensure_model "${MODEL}"
if [ "${DEBRIEF_MODEL}" != "${MODEL}" ]; then
  ensure_model "${DEBRIEF_MODEL}"
fi

echo "[start-hf] Launching Daniel Voice Avatar Agent on 0.0.0.0:${PORT}..."
exec node scripts/run-next.cjs start -H 0.0.0.0 -p "${PORT}"
