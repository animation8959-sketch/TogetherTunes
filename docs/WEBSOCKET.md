# TogetherTunes v2.0 WebSocket Synchronization Protocol

All Socket.IO connections require a valid JWT passed via `auth: { token }` or `Authorization: Bearer <token>`.

## Client → Server Events
| Event | Payload | Purpose |
|---|---|---|
| `SYNC_PING` | `(clientSentMs, ack)` | Returns `{ clientSentMs, serverTimeMs }` for 7-sample lowest-RTT NTP offset estimation. |
| `JOIN_ROOM` | `{ roomId }` | Joins room after verifying membership; returns latest state snapshot. |
| `LEAVE_ROOM` | `{ roomId? }` | Marks user offline and notifies partner. |
| `CLIENT_READY` | `{ roomId, isReady, rttMs?, driftMs? }` | Readiness & sync telemetry handshake. |
| `SYNC_COMMAND` | `SyncCommandPayload` | Executes authoritative command: `PLAY`, `PAUSE`, `RESUME`, `SEEK`, `NEXT`, `PREVIOUS`, `SONG_CHANGED`, `QUEUE_ADD`, `QUEUE_REMOVE`, `QUEUE_REORDER`, `REPEAT_CHANGED`, `SHUFFLE_CHANGED`, `CONTROL_LOCK_CHANGED`, `SLEEP_TIMER_UPDATED`. |
| `REACTION` | `{ roomId, reaction, trackId?, positionMs? }` | Sends `love`, `emotional`, `amazing`, `beautiful`, `funny`, or `favourite`. |

## Server → Client Events
| Event | Payload | Purpose |
|---|---|---|
| `SYNC_STATE` | `RoomPlaybackState` | Full server-authoritative state with `version`, `positionMs`, `serverTimestampMs`, and `scheduledStartAtMs`. |
| `PARTICIPANTS_UPDATED` | `{ participants }` | Live partner presence, readiness, RTT, and drift. |
| `REACTION_RECEIVED` | `ReactionEvent` | Floating animated reaction without interrupting playback. |
| `DEDICATION_RECEIVED` | `DedicationRecord` | Live notification when a wax-sealed song note arrives. |
| `SYNC_ERROR` | `{ message, code? }` | Recoverable command/lock/auth error message. |

## Drift Correction Policy
1. `< 80ms`: No adjustment (imperceptible).
2. `80ms – 800ms` (direct Howler audio): Smooth `playbackRate` adjustment (`0.98×` or `1.02×`).
3. `> threshold` (or hard seek): Direct synchronized seek to server-projected timestamp.
