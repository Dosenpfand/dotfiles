#!/usr/bin/env bash
# Run the llama.cpp (Vulkan) router: serves every GGUF in ~/models, loading them on demand.
#   llm                 -> router on http://127.0.0.1:9931 (web UI + OpenAI API; pi's default URL)
#   LLM_PORT=8080 llm   -> other port
#   llm --models-max 2  -> extra args go to llama-server
# Per-model settings live in ~/.config/llama/models.ini.
set -euo pipefail

MODELS_DIR="${LLM_MODELS_DIR:-$HOME/models}"
PRESET="${LLM_PRESET:-$HOME/.config/llama/models.ini}"
PORT="${LLM_PORT:-9931}"

preset_args=()
[[ -f "$PRESET" ]] && preset_args=(--models-preset "$PRESET")

# --models-max 1: only one model in RAM at a time (shared with the iGPU).
exec llama-server \
    --host 127.0.0.1 --port "$PORT" \
    --models-dir "$MODELS_DIR" \
    "${preset_args[@]}" \
    --models-max 1 \
    "$@"
