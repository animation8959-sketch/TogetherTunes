"""
Waveform peak extraction using FFmpeg raw PCM output (zero heavy numpy dependency required).
Produces normalized [0..1] peaks ready for WaveSurfer.js and canvas visualizers.
"""
from __future__ import annotations

import shutil
import struct
import subprocess
from pathlib import Path
from typing import Any, Dict, List

from .ffmpeg_service import AudioProcessingError


def compute_peaks_from_pcm_bytes(pcm_bytes: bytes, bins: int = 200) -> List[float]:
    sample_count = len(pcm_bytes) // 2
    if sample_count == 0 or bins <= 0:
        return [0.0] * max(bins, 0)

    samples = struct.unpack(f"<{sample_count}h", pcm_bytes[: sample_count * 2])
    chunk_size = max(1, sample_count // bins)
    peaks: List[float] = []
    max_val = 1.0

    for i in range(bins):
        start = i * chunk_size
        end = sample_count if i == bins - 1 else min(sample_count, start + chunk_size)
        if start >= end:
            peaks.append(0.0)
            continue
        # Use RMS-blended peak for smooth visual envelope
        peak = max(abs(s) for s in samples[start:end]) / 32768.0
        peaks.append(peak)
        if peak > max_val:
            max_val = peak

    # Normalize against global max so quiet tracks still render richly
    global_max = max(peaks) if peaks else 1.0
    scale = 1.0 / global_max if global_max > 0.01 else 1.0
    return [round(min(1.0, p * scale), 4) for p in peaks]


def generate_waveform(input_path: Path, track_id: str, duration_ms: int, bins: int = 240) -> Dict[str, Any]:
    if not shutil.which("ffmpeg"):
        raise AudioProcessingError("ffmpeg binary not installed")
    bins = max(32, min(int(bins), 1024))
    cmd = [
        "ffmpeg", "-v", "error",
        "-i", str(input_path),
        "-vn", "-ac", "1", "-ar", "4000",
        "-f", "s16le", "-",
    ]
    proc = subprocess.run(cmd, capture_output=True, timeout=120)
    if proc.returncode != 0:
        raise AudioProcessingError(f"ffmpeg waveform extraction failed: {proc.stderr.decode(errors='ignore')[:300]}")

    peaks = compute_peaks_from_pcm_bytes(proc.stdout, bins=bins)
    return {
        "trackId": track_id,
        "durationMs": duration_ms,
        "sampleRate": 4000,
        "peaks": peaks,
        "source": "ffmpeg",
    }
