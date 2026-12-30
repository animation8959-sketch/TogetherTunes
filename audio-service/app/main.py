"""
TogetherTunes Audio Processing Microservice (FastAPI + FFmpeg).
Handles audio validation, transcoding, LUFS loudness normalization,
metadata & artwork extraction, and waveform peak generation.
"""
from __future__ import annotations

import os
import time
from pathlib import Path
from typing import Optional

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field

from .ffmpeg_service import (
    AudioProcessingError,
    ensure_ffmpeg_available,
    extract_cover_art,
    extract_whisper_wav,
    measure_loudness_lufs,
    probe_metadata,
    transcode_audio,
    validate_audio_path,
)
from .waveform_service import generate_waveform

DATA_DIR = Path(os.getenv("DATA_DIR", "./data")).resolve()
INTERNAL_TOKEN = os.getenv("INTERNAL_SERVICE_TOKEN", "")
ALLOWED_ROOTS = [str(DATA_DIR)]

app = FastAPI(title="TogetherTunes Audio Service", version="2.0.0")


def verify_token(x_internal_token: Optional[str] = Header(default=None)):
    if INTERNAL_TOKEN and x_internal_token != INTERNAL_TOKEN:
        raise HTTPException(status_code=401, detail="Invalid internal service token")


class PathRequest(BaseModel):
    filePath: str = Field(..., min_length=1, max_length=512)


class ProcessRequest(BaseModel):
    trackId: str = Field(..., min_length=1, max_length=128)
    filePath: str = Field(..., min_length=1, max_length=512)
    outputFormat: str = Field(default="mp3", pattern="^(mp3|aac|opus)$")
    bitrate: str = Field(default="192k", pattern="^(64|96|128|160|192|256|320)k$")
    normalize: bool = True
    generateWaveform: bool = True
    waveformBins: int = Field(default=240, ge=32, le=1024)
    extractArtwork: bool = True
    generatePreview: bool = False
    previewDurationSec: int = Field(default=30, ge=10, le=90)


class WaveformRequest(BaseModel):
    trackId: str = Field(..., min_length=1, max_length=128)
    filePath: str = Field(..., min_length=1, max_length=512)
    bins: int = Field(default=240, ge=32, le=1024)


class WhisperWavRequest(BaseModel):
    trackId: str = Field(..., min_length=1, max_length=128)
    filePath: str = Field(..., min_length=1, max_length=512)


@app.get("/health")
def health():
    bins = ensure_ffmpeg_available()
    return {
        "status": "ok" if bins["ffmpeg"] and bins["ffprobe"] else "degraded",
        "service": "audio-service",
        "version": "2.0.0",
        "ffmpeg": bool(bins["ffmpeg"]),
        "ffprobe": bool(bins["ffprobe"]),
        "dataDir": str(DATA_DIR),
    }


@app.post("/validate", dependencies=[Depends(verify_token)])
def validate(req: PathRequest):
    t0 = time.perf_counter()
    try:
        p = validate_audio_path(req.filePath, ALLOWED_ROOTS)
        meta = probe_metadata(p)
        return {
            "valid": True,
            "metadata": meta,
            "elapsedMs": round((time.perf_counter() - t0) * 1000, 1),
        }
    except AudioProcessingError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.post("/metadata", dependencies=[Depends(verify_token)])
def metadata(req: PathRequest):
    try:
        p = validate_audio_path(req.filePath, ALLOWED_ROOTS)
        meta = probe_metadata(p)
        meta["loudnessLufs"] = measure_loudness_lufs(p)
        return meta
    except AudioProcessingError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.post("/waveform", dependencies=[Depends(verify_token)])
def waveform(req: WaveformRequest):
    t0 = time.perf_counter()
    try:
        p = validate_audio_path(req.filePath, ALLOWED_ROOTS)
        meta = probe_metadata(p)
        wf = generate_waveform(p, req.trackId, meta["durationMs"], bins=req.bins)
        wf["elapsedMs"] = round((time.perf_counter() - t0) * 1000, 1)
        return wf
    except AudioProcessingError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


def cleanup_temp_dir(tmp_dir: Path, max_age_seconds: int = 3600) -> int:
    """Removes stale temporary FFmpeg files older than max_age_seconds."""
    if not tmp_dir.exists():
        return 0
    import time
    now = time.time()
    removed = 0
    for f in tmp_dir.iterdir():
        if f.is_file() and (now - f.stat().st_mtime) > max_age_seconds:
            try:
                f.unlink()
                removed += 1
            except OSError:
                pass
    return removed


@app.post("/prepare-whisper-wav", dependencies=[Depends(verify_token)])
def prepare_whisper_wav(req: WhisperWavRequest):
    t0 = time.perf_counter()
    try:
        p = validate_audio_path(req.filePath, ALLOWED_ROOTS)
        safe_id = "".join(ch for ch in req.trackId if ch.isalnum() or ch in "-_")
        tmp_dir = DATA_DIR / "tmp"
        cleanup_temp_dir(tmp_dir)
        out_wav = tmp_dir / f"{safe_id}_16k.wav"
        extract_whisper_wav(p, out_wav)
        return {
            "trackId": req.trackId,
            "wavPath": str(out_wav),
            "elapsedMs": round((time.perf_counter() - t0) * 1000, 1),
        }
    except AudioProcessingError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.post("/process", dependencies=[Depends(verify_token)])
def process_audio(req: ProcessRequest):
    t0 = time.perf_counter()
    try:
        src = validate_audio_path(req.filePath, ALLOWED_ROOTS)
        meta = probe_metadata(src)
        safe_id = "".join(ch for ch in req.trackId if ch.isalnum() or ch in "-_")
        ext = {"mp3": ".mp3", "aac": ".m4a", "opus": ".opus"}[req.outputFormat]

        processed_path = DATA_DIR / "processed" / f"{safe_id}{ext}"
        transcode_audio(
            input_path=src,
            output_path=processed_path,
            output_format=req.outputFormat,
            bitrate=req.bitrate,
            normalize=req.normalize,
        )

        loudness = measure_loudness_lufs(processed_path)
        meta["loudnessLufs"] = loudness

        artwork_path: Optional[str] = None
        if req.extractArtwork and meta.get("hasCoverArt"):
            art_out = DATA_DIR / "artwork" / f"{safe_id}.jpg"
            if extract_cover_art(src, art_out):
                artwork_path = str(art_out)

        preview_path: Optional[str] = None
        if req.generatePreview:
            prev_out = DATA_DIR / "previews" / f"{safe_id}_preview.mp3"
            transcode_audio(
                input_path=processed_path,
                output_path=prev_out,
                output_format="mp3",
                bitrate="128k",
                normalize=True,
                max_duration_sec=req.previewDurationSec,
            )
            preview_path = str(prev_out)

        waveform_data = None
        if req.generateWaveform:
            waveform_data = generate_waveform(processed_path, req.trackId, meta["durationMs"], bins=req.waveformBins)

        return {
            "trackId": req.trackId,
            "processedPath": str(processed_path),
            "previewPath": preview_path,
            "artworkPath": artwork_path,
            "metadata": meta,
            "waveform": waveform_data,
            "elapsedMs": round((time.perf_counter() - t0) * 1000, 1),
        }
    except AudioProcessingError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
