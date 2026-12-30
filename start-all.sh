#!/usr/bin/env bash
set -euo pipefail
echo "Starting TogetherTunes v2.2 stack via Docker Compose..."
if [ ! -f .env ]; then
  cp .env.example .env
fi
if command -v nvidia-smi >/dev/null 2>&1; then
  echo "NVIDIA GPU detected — starting with Faster-Whisper GPU profile..."
  docker compose --profile gpu up --build
else
  echo "No GPU detected — starting CPU-safe mode..."
  docker compose up --build
fi
