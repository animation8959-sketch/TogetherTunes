# TogetherTunes v2.0 REST API Reference

All endpoints except `/api/health`, `/api/auth/signup`, `/api/auth/login`, and `/api/music/providers` require `Authorization: Bearer <JWT>`.

## Auth
- `GET  /api/auth/providers` — Returns `{ googleEnabled, googleClientId }` for Gmail OAuth
- `POST /api/auth/signup` — Create user `{ email, password, displayName, city? }`
- `POST /api/auth/login` — Authenticate `{ email, password }` → `{ token, user }`
- `POST /api/auth/google` — Verify Google ID token `{ credential }` server-side via Google `tokeninfo` → `{ token, user }`
- `GET  /api/auth/me` — Current authenticated user

## Private Rooms
- `GET  /api/rooms` — List user's rooms
- `POST /api/rooms` — Create room `{ name, maxMembers?, isPrivate? }`
- `POST /api/rooms/join` — Join via invite `{ code }`
- `GET  /api/rooms/:roomId` — Fetch room metadata, members, and authoritative playback state

## Music Engine
- `GET  /api/music/providers` — List authorized providers and availability
- `GET  /api/music/search?q=&provider=&genre=&language=&limit=` — Normalized multi-provider search
- `GET  /api/music/uploads` — List user's uploaded tracks
- `POST /api/music/upload` — Multipart `audio` upload (SHA-256 deduplicated, queues non-blocking FFmpeg processing)
- `GET  /api/music/stream/:trackId` — Authenticated HTTP Range (`206 Partial Content`) stream
- `GET  /api/music/:trackId` — Track record
- `GET  /api/music/:trackId/playback` — Playback adapter info & URL
- `GET  /api/music/:trackId/metadata` — Codec, duration, loudness (LUFS), hash
- `GET  /api/music/:trackId/waveform` — Cached FFmpeg normalized peaks
- `GET  /api/music/:trackId/subtitles` — Stored captions/lyrics
- `PUT  /api/music/:trackId/subtitles` — Save user-edited timestamped segments
- `GET  /api/music/lyrics?trackId=&title=&artist=&durationMs=` — Fetch stored or LRCLIB lyrics
- `POST /api/music/process` — Trigger FFmpeg reprocessing `{ trackId }`

## Subtitles & Background Jobs
- `POST /api/subtitles/generate` — Trigger Faster-Whisper auto-captions `{ trackId, language? }`
- `GET  /api/jobs/:jobId` — Poll background job status & progress (`0..100`)

## Social & Personal
- `GET/POST/DELETE /api/playlists` (+ `/:id/tracks`)
- `GET/POST/DELETE /api/memories`
- `GET/POST /api/dedications` (+ `/:id/open`)
- `GET /api/favourites` & `POST /api/favourites/toggle`
- `PUT /api/profile` & `GET /api/stats`
