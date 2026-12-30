"""
Exporters for TogetherTunes Subtitle Service: JSON, SRT, WebVTT.
Always marks Whisper output as auto-generated captions (not official song lyrics).
"""
from __future__ import annotations

from typing import Any, Dict, List


def _fmt_srt_time(ms: int) -> str:
    ms = max(0, int(ms))
    h = ms // 3_600_000
    m = (ms % 3_600_000) // 60_000
    s = (ms % 60_000) // 1000
    rem = ms % 1000
    return f"{h:02d}:{m:02d}:{s:02d},{rem:03d}"


def _fmt_vtt_time(ms: int) -> str:
    return _fmt_srt_time(ms).replace(",", ".")


def to_srt(segments: List[Dict[str, Any]]) -> str:
    lines: List[str] = []
    for idx, seg in enumerate(segments, start=1):
        start = _fmt_srt_time(seg.get("startMs", 0))
        end = _fmt_srt_time(seg.get("endMs", 0))
        text = str(seg.get("text", "")).strip()
        if not text:
            continue
        lines.append(f"{idx}\n{start} --> {end}\n{text}\n")
    return "\n".join(lines).strip() + ("\n" if lines else "")


def to_webvtt(segments: List[Dict[str, Any]], note: str = "Auto-generated captions via Faster-Whisper") -> str:
    header = f"WEBVTT\nNOTE {note}\n\n"
    blocks: List[str] = []
    for seg in segments:
        start = _fmt_vtt_time(seg.get("startMs", 0))
        end = _fmt_vtt_time(seg.get("endMs", 0))
        text = str(seg.get("text", "")).strip()
        if not text:
            continue
        blocks.append(f"{start} --> {end}\n{text}")
    return header + "\n\n".join(blocks) + ("\n" if blocks else "")
