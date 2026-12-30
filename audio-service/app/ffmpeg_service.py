"""
Safe FFmpeg audio processing wrapper for TogetherTunes audio-service.
- Never uses shell=True
- Strictly allowlists formats, codecs, and numeric parameters
- Cleans up temporary files deterministically
"""
from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import tempfile
from pathlib import Path
from typing import Any, Dict, Optional

ALLOWED_INPUT_EXTS = {".mp3", ".wav", ".flac", ".aac", ".m4a", ".ogg", ".opus", ".webm"}
ALLOWED_OUTPUT_FORMATS = {
    "mp3": ("libmp3lame", ".mp3"),
    "aac": ("aac", ".m4a"),
    "opus": ("libopus", ".opus"),
}
SAFE_BITRATE_RE = re.compile(r"^(64|96|128|160|192|256|320)k$")


class AudioProcessingError(RuntimeError):
    pass


def ensure_ffmpeg_available() -> Dict[str, Optional[str]]:
    return {
        "ffmpeg": shutil.which("ffmpeg"),
        "ffprobe": shutil.which("ffprobe"),
    }


def validate_audio_path(file_path: str, allowed_roots: Optional[list[str]] = None) -> Path:
    p = Path(file_path).resolve()
    if not p.exists() or not p.is_file():
        raise AudioProcessingError(f"Audio file not found: {p.name}")
    if p.suffix.lower() not in ALLOWED_INPUT_EXTS:
        raise AudioProcessingError(f"Unsupported audio extension: {p.suffix}")
    if allowed_roots:
        roots = [Path(r).resolve() for r in allowed_roots]
        if not any(p == r or r in p.parents for r in roots):
            raise AudioProcessingError("File path is outside permitted storage directories")
    return p


def probe_metadata(file_path: Path) -> Dict[str, Any]:
    """Extracts container, codec, duration, sample rate, channels, bitrate, and tags via ffprobe."""
    if not shutil.which("ffprobe"):
        raise AudioProcessingError("ffprobe binary not installed")

    cmd = [
        "ffprobe",
        "-v", "quiet",
        "-print_format", "json",
        "-show_format",
        "-show_streams",
        str(file_path),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, timeout=30)
    if proc.returncode != 0:
        raise AudioProcessingError(f"ffprobe failed: {proc.stderr[:300]}")

    raw = json.loads(proc.stdout or "{}")
    fmt = raw.get("format") or {}
    streams = raw.get("streams") or []
    audio_stream = next((s for s in streams if s.get("codec_type") == "audio"), None)
    if not audio_stream:
        raise AudioProcessingError("File does not contain a valid audio stream")

    has_cover = any(
        s.get("codec_type") == "video" and (s.get("disposition") or {}).get("attached_pic") == 1
        for s in streams
    )
    tags = {k.lower(): v for k, v in (fmt.get("tags") or {}).items()}
    duration_sec = float(fmt.get("duration") or audio_stream.get("duration") or 0.0)

    return {
        "durationMs": max(0, int(round(duration_sec * 1000))),
        "format": fmt.get("format_name"),
        "codec": audio_stream.get("codec_name"),
        "sampleRate": int(audio_stream.get("sample_rate") or 0),
        "channels": int(audio_stream.get("channels") or 0),
        "bitrate": int(fmt.get("bit_rate") or audio_stream.get("bit_rate") or 0),
        "sizeBytes": int(fmt.get("size") or file_path.stat().st_size),
        "hasCoverArt": has_cover,
        "title": tags.get("title"),
        "artist": tags.get("artist") or tags.get("album_artist"),
        "album": tags.get("album"),
        "genre": tags.get("genre"),
        "date": tags.get("date") or tags.get("year"),
    }


def extract_cover_art(file_path: Path, out_path: Path) -> bool:
    """Extracts embedded cover art image if present."""
    if not shutil.which("ffmpeg"):
        return False
    out_path.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        "ffmpeg", "-y", "-v", "error",
        "-i", str(file_path),
        "-an", "-vcodec", "mjpeg",
        "-frames:v", "1",
        str(out_path),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, timeout=30)
    return proc.returncode == 0 and out_path.exists() and out_path.stat().st_size > 0


def measure_loudness_lufs(file_path: Path) -> Optional[float]:
    """Measures integrated loudness using FFmpeg EBU R128 loudnorm first pass."""
    if not shutil.which("ffmpeg"):
        return None
    cmd = [
        "ffmpeg", "-v", "info",
        "-i", str(file_path),
        "-af", "loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json",
        "-f", "null", "-",
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, timeout=120)
    match = re.search(r"\{\s*\"input_i\"[\s\S]*?\}", proc.stderr or "")
    if not match:
        return None
    try:
        data = json.loads(match.group(0))
        val = float(data.get("input_i"))
        if val != float("-inf") and val != float("inf"):
            return round(val, 2)
    except (ValueError, json.JSONDecodeError):
        return None
    return None


def transcode_audio(
    input_path: Path,
    output_path: Path,
    output_format: str = "mp3",
    bitrate: str = "192k",
    normalize: bool = True,
    max_duration_sec: Optional[int] = None,
) -> Path:
    """Transcodes authorized audio to browser-compatible MP3/AAC/Opus with optional EBU R128 loudnorm."""
    if not shutil.which("ffmpeg"):
        raise AudioProcessingError("ffmpeg binary not installed")
    if output_format not in ALLOWED_OUTPUT_FORMATS:
        raise AudioProcessingError(f"Output format not allowed: {output_format}")
    if not SAFE_BITRATE_RE.match(bitrate):
        raise AudioProcessingError(f"Bitrate not allowed: {bitrate}")

    codec, _ext = ALLOWED_OUTPUT_FORMATS[output_format]
    output_path.parent.mkdir(parents=True, exist_ok=True)

    with tempfile.NamedTemporaryFile(dir=output_path.parent, suffix=_ext, delete=False) as tmp:
        tmp_path = Path(tmp.name)

    try:
        cmd = [
            "ffmpeg", "-y", "-v", "error",
            "-i", str(input_path),
            "-vn",
        ]
        if max_duration_sec is not None and max_duration_sec > 0:
            cmd += ["-t", str(int(min(max_duration_sec, 600)))]
        if normalize:
            cmd += ["-af", "loudnorm=I=-14:TP=-1.5:LRA=11"]
        cmd += ["-ac", "2", "-ar", "44100" if output_format != "opus" else "48000"]
        cmd += ["-c:a", codec, "-b:a", bitrate]
        if output_format == "aac":
            cmd += ["-movflags", "+faststart"]
        cmd.append(str(tmp_path))

        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=300)
        if proc.returncode != 0:
            raise AudioProcessingError(f"ffmpeg transcode failed: {proc.stderr[:400]}")

        os.replace(tmp_path, output_path)
        return output_path
    finally:
        if tmp_path.exists():
            try:
                tmp_path.unlink()
            except OSError:
                pass


def extract_whisper_wav(input_path: Path, output_wav: Path) -> Path:
    """Converts audio into 16kHz mono PCM WAV optimal for Faster-Whisper transcription."""
    if not shutil.which("ffmpeg"):
        raise AudioProcessingError("ffmpeg binary not installed")
    output_wav.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        "ffmpeg", "-y", "-v", "error",
        "-i", str(input_path),
        "-vn", "-ac", "1", "-ar", "16000",
        "-c:a", "pcm_s16le",
        str(output_wav),
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, timeout=180)
    if proc.returncode != 0:
        raise AudioProcessingError(f"ffmpeg wav extract failed: {proc.stderr[:300]}")
    return output_wav
