# Deployment Guide

## Environment Variables
Copy `.env.example` to `.env` and set strong random values for:
- `JWT_SECRET` (64+ chars)
- `INTERNAL_SERVICE_TOKEN` (shared between backend, `audio-service`, and `subtitle-service`)
- `POSTGRES_PASSWORD`
- `CORS_ORIGIN` (exact frontend origin, e.g. `https://app.yourdomain.com`)
- `GOOGLE_CLIENT_ID` (optional, OAuth 2.0 Web Client ID for "Continue with Gmail" — configure Authorized JavaScript Origins in Google Cloud Console)
- `YOUTUBE_API_KEY` (optional, server-side only — never in frontend env!)

## Production Docker Compose
- Standard CPU mode: `docker compose up -d --build`
- GPU T4/RTX Faster-Whisper mode: `docker compose --profile gpu up -d --build`

## Running Without GPU
The default `subtitle-service/Dockerfile` runs Faster-Whisper with `device=cpu` and `compute_type=int8` using the `small` model. On low-memory servers, set `WHISPER_MODEL=tiny` or `base`, or run the subtitle worker remotely on a GPU host / Colab T4.

## Security Checklist
- Never expose `YOUTUBE_API_KEY`, `JWT_SECRET`, or `INTERNAL_SERVICE_TOKEN` in `VITE_*` variables.
- Terminate TLS (HTTPS/WSS) at Nginx/Cloudflare/load balancer before exposing publicly.
- Keep `capacitor.config.json` configured with `cleartext: false` and `allowMixedContent: false`.
