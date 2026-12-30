import struct
import pytest
from pathlib import Path
from app.waveform_service import compute_peaks_from_pcm_bytes
from app.ffmpeg_service import validate_audio_path, AudioProcessingError


def test_compute_peaks_empty():
    assert compute_peaks_from_pcm_bytes(b"", bins=10) == [0.0] * 10


def test_compute_peaks_normalized():
    samples = [0, 8192, -16384, 32767, 16384, -8192, 0, 0] * 50
    pcm = struct.pack(f"<{len(samples)}h", *samples)
    peaks = compute_peaks_from_pcm_bytes(pcm, bins=40)
    assert len(peaks) == 40
    assert max(peaks) == 1.0
    assert min(peaks) >= 0.0


def test_validate_audio_path_rejects_missing():
    with pytest.raises(AudioProcessingError):
        validate_audio_path("/tmp/definitely_missing_12345.mp3")


def test_validate_audio_path_rejects_bad_ext(tmp_path: Path):
    bad = tmp_path / "script.sh"
    bad.write_text("echo hi")
    with pytest.raises(AudioProcessingError):
        validate_audio_path(str(bad), [str(tmp_path)])


def test_validate_audio_path_rejects_escape(tmp_path: Path):
    root = tmp_path / "allowed"
    root.mkdir()
    outside = tmp_path / "outside.mp3"
    outside.write_bytes(b"fake")
    with pytest.raises(AudioProcessingError):
        validate_audio_path(str(outside), [str(root)])
