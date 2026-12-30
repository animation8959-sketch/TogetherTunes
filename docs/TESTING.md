# Testing & Quality Assurance Guide

## Automated Test Suites
1. **Backend Sync Engine (`backend/tests/syncEngine.test.ts`)**
   - Partner A plays → Partner B scheduled timestamp projection
   - Partner B pauses → Partner A resumes at exact position
   - Collaborative queue add, drag reorder, remove, `NEXT`, `addedByName`
   - Control-lock enforcement & unlock by either partner
   - Shared sleep timer expiry pause
   - LRC timestamp parser sorting
2. **Audio Service (`audio-service/tests/test_audio_service.py`)**
   - Waveform peak normalization & empty PCM guard
   - Path validation (missing file, disallowed extension, directory traversal escape)
3. **Subtitle Service (`subtitle-service/tests/test_exporters.py`)**
   - SRT & WebVTT timestamp formatting and auto-caption disclaimer header

## Manual Two-Device Scenarios (All 12 Required Flows)
1. Partner A & B join from separate devices/browsers.
2. Partner A & B join from different networks (Wi-Fi vs cellular).
3. Partner A selects a song → Partner B starts within scheduled lead window.
4. Partner B pauses → Partner A pauses at matching timestamp.
5. Partner A resumes → Partner B resumes in lockstep.
6. Partner B skips → both advance to next queued song.
7. Simultaneous song selection → deterministic monotonic `state.version` winner.
8. One partner loses internet → reconnection banner displays.
9. Partner reconnects → `JOIN_ROOM` restores authoritative state & corrects drift.
10. Both modify queue concurrently → serialized server queue remains consistent.
11. Sleep timer set → local fade over last 60s, both pause together when timer expires.
12. Refresh/close & reopen → saved room ID rejoins automatically.
