"""
TogetherTunes Subtitle Generation Microservice (FastAPI + Faster-Whisper + optional WhisperX).
Supports async job execution, progress polling, caching, and JSON/SRT/WebVTT exports.
"""
from __future__ import annotations

import json
import os
import threading
import time
from pathlib import Path
from typing import Optional

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, Field

from .exporters import to_srt, to_webvtt
from .job_store import JobStore
from .whisper_engine import SubtitleEngineError, WhisperEngine

DATA_DIR = Path(os.getenv("DATA_DIR", "./data")).resolve()
CACHE_DIR = DATA_DIR / "subtitles"
INTERNAL_TOKEN = os.getenv("INTERNAL_SERVICE_TOKEN", "")
ALLOWED_EXTS = {".mp3", ".wav", ".flac", ".aac", ".m4a", ".ogg", ".opus", ".webm"}

app = FastAPI(title="TogetherTunes Subtitle Service", version="2.0.0")
engine = WhisperEngine()
jobs = JobStore()


def verify_token(x_internal_token: Optional[str] = Header(default=None)):
    if INTERNAL_TOKEN and x_internal_token != INTERNAL_TOKEN:
        raise HTTPException(status_code=401, detail="Invalid internal service token")


def _safe_id(track_id: str) -> str:
    return "".join(ch for ch in track_id if ch.isalnum() or ch in "-_")


def _cache_path(track_id: str) -> Path:
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    return CACHE_DIR / f"{_safe_id(track_id)}.json"


def _validate_path(file_path: str) -> Path:
    p = Path(file_path).resolve()
    if not p.exists() or not p.is_file():
        raise SubtitleEngineError(f"Audio file not found: {p.name}")
    if p.suffix.lower() not in ALLOWED_EXTS:
        raise SubtitleEngineError(f"Unsupported extension: {p.suffix}")
    if p != DATA_DIR and DATA_DIR not in p.parents:
        raise SubtitleEngineError("Audio path outside permitted DATA_DIR")
    return p


class TranscribeRequest(BaseModel):
    trackId: str = Field(..., min_length=1, max_length=128)
    filePath: str = Field(..., min_length=1, max_length=512)
    language: Optional[str] = Field(default=None, max_length=12)
    wordTimestamps: bool = True
    force: bool = False


@app.get("/health")
def health():
    return {
        "status": "ok",
        "service": "subtitle-service",
        "version": "2.0.0",
        "model": engine.model_name,
        "device": engine.device,
        "computeType": engine.compute_type,
        "whisperxEnabled": engine.enable_whisperx,
        "modelLoaded": engine.is_model_loaded(),
    }


def _run_job(job_id: str, req: TranscribeRequest, audio_path: Path):
    t0 = time.perf_counter()
    jobs.update(job_id, status="active", progress=5, message="Starting transcription job")
    try:
        def progress_cb(pct: int, msg: str):
            jobs.update(job_id, progress=pct, message=msg)

        result = engine.transcribe(
            file_path=audio_path,
            track_id=req.trackId,
            language=req.language,
            word_timestamps=req.wordTimestamps,
            on_progress=progress_cb,
        )
        _cache_path(req.trackId).write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding="utf-8")
        result["jobDurationMs"] = round((time.perf_counter() - t0) * 1000, 1)
        jobs.update(job_id, status="completed", progress=100, message="Captions ready", result=result)
    except Exception as exc:
        jobs.update(job_id, status="failed", error=str(exc), message=f"Transcription failed: {exc}")


@app.post("/transcribe", dependencies=[Depends(verify_token)])
def transcribe(req: TranscribeRequest):
    cache = _cache_path(req.trackId)
    if cache.exists() and not req.force:
        cached = json.loads(cache.read_text(encoding="utf-8"))
        return {"cached": True, "subtitles": cached}

    # Duplicate-job prevention: reuse any active job for this track
    existing_active = jobs.find_active_for_track(req.trackId)
    if existing_active:
        return {"cached": False, "deduplicated": True, "job": existing_active}

    try:
        audio_path = _validate_path(req.filePath)
    except SubtitleEngineError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    job = jobs.create(req.trackId)
    thread = threading.Thread(target=_run_job, args=(job["id"], req, audio_path), daemon=True)
    thread.start()
    return {"cached": False, "deduplicated": False, "job": job}


@app.get("/jobs/{job_id}", dependencies=[Depends(verify_token)])
def get_job(job_id: str):
    job = jobs.get(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    return job


@app.get("/subtitles/{track_id}", dependencies=[Depends(verify_token)])
def get_subtitles(track_id: str):
    cache = _cache_path(track_id)
    if not cache.exists():
        raise HTTPException(status_code=404, detail="No cached captions for this track")
    return json.loads(cache.read_text(encoding="utf-8"))


@app.get("/export/{track_id}/{fmt}", dependencies=[Depends(verify_token)])
def export_subtitles(track_id: str, fmt: str):
    cache = _cache_path(track_id)
    if not cache.exists():
        raise HTTPException(status_code=404, detail="No cached captions for this track")
    data = json.loads(cache.read_text(encoding="utf-8"))
    segments = data.get("segments") or []
    if fmt == "json":
        return data
    if fmt == "srt":
        return PlainTextResponse(to_srt(segments), media_type="text/plain; charset=utf-8")
    if fmt in ("vtt", "webvtt"):
        return PlainTextResponse(to_webvtt(segments), media_type="text/vtt; charset=utf-8")
    raise HTTPException(status_code=400, detail="Supported formats: json, srt, vtt")
