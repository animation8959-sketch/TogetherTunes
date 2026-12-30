from app.exporters import to_srt, to_webvtt

SAMPLE = [
    {"id": "seg-0", "startMs": 1250, "endMs": 4500, "text": "Hello from miles away"},
    {"id": "seg-1", "startMs": 5000, "endMs": 8250, "text": "Listening to the same song"},
]


def test_srt_export():
    srt = to_srt(SAMPLE)
    assert "1\n00:00:01,250 --> 00:00:04,500\nHello from miles away" in srt
    assert "2\n00:00:05,000 --> 00:00:08,250\nListening to the same song" in srt


def test_webvtt_export():
    vtt = to_webvtt(SAMPLE)
    assert vtt.startswith("WEBVTT\nNOTE Auto-generated captions")
    assert "00:00:01.250 --> 00:00:04.500\nHello from miles away" in vtt


def test_empty_segments():
    assert to_srt([]) == ""
    assert to_webvtt([]).startswith("WEBVTT")
