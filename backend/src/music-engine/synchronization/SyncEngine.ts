import {
  NormalizedTrack,
  PartnerPresence,
  QueueItem,
  RepeatMode,
  RoomPlaybackState,
  SyncCommandPayload,
} from '../../../../shared/types/index.js';
import { config } from '../../config.js';
import { AppError } from '../ErrorRecoveryService.js';

export interface SyncCommandResult {
  state: RoomPlaybackState;
  changed: boolean;
  reason?: string;
}

/**
 * Server-authoritative real-time playback synchronization engine.
 * - Computes exact server-projected position from timestamps.
 * - Uses monotonic state versioning for deterministic conflict resolution.
 * - Supports scheduled future start timestamps so both partners begin together.
 * - Enforces control-lock mode while keeping volume strictly local to each client.
 */
export class SyncEngine {
  createInitialState(roomId: string): RoomPlaybackState {
    return {
      roomId,
      version: 0,
      currentTrack: null,
      status: 'idle',
      positionMs: 0,
      serverTimestampMs: Date.now(),
      scheduledStartAtMs: null,
      queue: [],
      history: [],
      repeatMode: 'off',
      shuffle: false,
      controlLocked: false,
      sleepTimerEndsAtMs: null,
      sleepTimerMinutes: null,
      sleepTimerSetBy: null,
      lastAction: null,
      participants: [],
    };
  }

  /** Calculates authoritative playback position at a given server timestamp. */
  computePositionMs(state: RoomPlaybackState, nowMs = Date.now()): number {
    if (!state.currentTrack) return 0;
    const duration = state.currentTrack.durationMs || 0;
    if (state.status !== 'playing') {
      return Math.max(0, duration > 0 ? Math.min(duration, state.positionMs) : state.positionMs);
    }
    const anchor = state.scheduledStartAtMs && nowMs < state.scheduledStartAtMs
      ? state.scheduledStartAtMs
      : state.serverTimestampMs;
    const elapsed = Math.max(0, nowMs - anchor);
    const raw = state.positionMs + elapsed;
    return duration > 0 ? Math.min(duration, raw) : raw;
  }

  /** Returns true if a sleep timer has expired and pauses playback if so. */
  checkSleepTimer(state: RoomPlaybackState, nowMs = Date.now()): SyncCommandResult {
    if (!state.sleepTimerEndsAtMs || nowMs < state.sleepTimerEndsAtMs) {
      return { state, changed: false };
    }
    const pos = this.computePositionMs(state, nowMs);
    const nextState: RoomPlaybackState = {
      ...state,
      version: state.version + 1,
      status: state.currentTrack ? 'paused' : 'idle',
      positionMs: pos,
      serverTimestampMs: nowMs,
      scheduledStartAtMs: null,
      sleepTimerEndsAtMs: null,
      sleepTimerMinutes: null,
      sleepTimerSetBy: null,
      lastAction: {
        type: 'SLEEP_TIMER_UPDATED',
        userId: 'system',
        displayName: 'Sleep Timer',
        atMs: nowMs,
        detail: 'Sleep timer expired — playback paused gently',
      },
    };
    return { state: nextState, changed: true };
  }

  applyCommand(
    current: RoomPlaybackState,
    payload: SyncCommandPayload,
    actor: { userId: string; displayName: string },
    nowMs = Date.now(),
  ): SyncCommandResult {
    const next: RoomPlaybackState = {
      ...current,
      queue: current.queue.map((q) => ({ ...q })),
      history: [...current.history],
      participants: current.participants.map((p) => ({ ...p })),
    };

    // Control-lock mode prevents accidental playback changes (except unlocking or sleep cancel)
    const lockProtectedTypes = new Set([
      'PLAY', 'PAUSE', 'RESUME', 'SEEK', 'NEXT', 'PREVIOUS',
      'SONG_CHANGED', 'QUEUE_ADD', 'QUEUE_REMOVE', 'QUEUE_REORDER',
      'REPEAT_CHANGED', 'SHUFFLE_CHANGED',
    ]);
    if (next.controlLocked && lockProtectedTypes.has(payload.type)) {
      throw new AppError(
        'Playback controls are locked. Either partner can unlock them.',
        423,
        'CONTROL_LOCKED',
        true,
      );
    }

    // Deterministic version check: tolerate stale clients only if difference is non-destructive,
    // otherwise project against authoritative server timestamp.
    const staleVersion =
      typeof payload.expectedVersion === 'number' && payload.expectedVersion < current.version;

    const currentPos = this.computePositionMs(current, nowMs);
    const pushHistory = (track: NormalizedTrack | null) => {
      if (!track) return;
      const filtered = next.history.filter((h) => h.id !== track.id);
      next.history = [{ ...track, addedAtMs: nowMs }, ...filtered].slice(0, config.maxHistoryPerRoom);
    };

    const startTrack = (track: NormalizedTrack, startPosMs = 0, useScheduledStart = true) => {
      if (next.currentTrack && next.currentTrack.id !== track.id) {
        pushHistory(next.currentTrack);
      }
      next.currentTrack = { ...track };
      next.status = 'playing';
      next.positionMs = Math.max(0, startPosMs);
      const scheduled = useScheduledStart ? nowMs + config.scheduledStartLeadMs : null;
      next.scheduledStartAtMs = scheduled;
      next.serverTimestampMs = scheduled ?? nowMs;
      pushHistory(track);
    };

    switch (payload.type) {
      case 'CONTROL_LOCK_CHANGED': {
        next.controlLocked = Boolean(payload.controlLocked);
        next.lockedBy = next.controlLocked ? actor.displayName : undefined;
        break;
      }

      case 'SONG_CHANGED':
      case 'PLAY': {
        if (payload.track) {
          if (!payload.track.id || !payload.track.playbackUrl) {
            throw new AppError('Track is missing an authorized playback source', 400, 'INVALID_TRACK');
          }
          startTrack(payload.track, payload.positionMs ?? 0, true);
        } else if (next.currentTrack) {
          next.status = 'playing';
          next.positionMs = payload.positionMs ?? currentPos;
          const scheduled = nowMs + config.scheduledStartLeadMs;
          next.scheduledStartAtMs = scheduled;
          next.serverTimestampMs = scheduled;
        } else if (next.queue.length > 0) {
          const [first, ...rest] = next.queue;
          next.queue = rest.map((q, idx) => ({ ...q, orderIndex: idx }));
          startTrack(first, 0, true);
        } else {
          return { state: current, changed: false, reason: 'No track selected' };
        }
        break;
      }

      case 'PAUSE': {
        if (!next.currentTrack) return { state: current, changed: false };
        next.status = 'paused';
        next.positionMs = currentPos;
        next.scheduledStartAtMs = null;
        next.serverTimestampMs = nowMs;
        break;
      }

      case 'RESUME': {
        if (!next.currentTrack) return { state: current, changed: false };
        next.status = 'playing';
        next.positionMs = payload.positionMs !== undefined ? Math.max(0, payload.positionMs) : currentPos;
        const scheduled = nowMs + config.scheduledStartLeadMs;
        next.scheduledStartAtMs = scheduled;
        next.serverTimestampMs = scheduled;
        break;
      }

      case 'SEEK': {
        if (!next.currentTrack) return { state: current, changed: false };
        const duration = next.currentTrack.durationMs || 0;
        const target = Math.max(0, Number(payload.positionMs ?? 0));
        next.positionMs = duration > 0 ? Math.min(duration, target) : target;
        if (next.status === 'playing') {
          const scheduled = nowMs + 150;
          next.scheduledStartAtMs = scheduled;
          next.serverTimestampMs = scheduled;
        } else {
          next.scheduledStartAtMs = null;
          next.serverTimestampMs = nowMs;
        }
        break;
      }

      case 'NEXT': {
        if (next.repeatMode === 'one' && next.currentTrack && !payload.track) {
          startTrack(next.currentTrack, 0, true);
          break;
        }
        if (next.queue.length > 0) {
          const idx = next.shuffle ? Math.floor(Math.random() * next.queue.length) : 0;
          const [chosen] = next.queue.splice(idx, 1);
          next.queue = next.queue.map((q, i) => ({ ...q, orderIndex: i }));
          if (next.repeatMode === 'all' && next.currentTrack) {
            next.queue.push({
              ...next.currentTrack,
              queueItemId: `q-${nowMs}-${Math.random().toString(36).slice(2, 7)}`,
              orderIndex: next.queue.length,
            });
          }
          startTrack(chosen, 0, true);
        } else if (next.repeatMode === 'all' && next.currentTrack) {
          startTrack(next.currentTrack, 0, true);
        } else if (next.currentTrack) {
          next.status = 'paused';
          next.positionMs = next.currentTrack.durationMs || currentPos;
          next.scheduledStartAtMs = null;
          next.serverTimestampMs = nowMs;
        } else {
          return { state: current, changed: false };
        }
        break;
      }

      case 'PREVIOUS': {
        if (currentPos > 4000 && next.currentTrack) {
          next.positionMs = 0;
          next.scheduledStartAtMs = next.status === 'playing' ? nowMs + 150 : null;
          next.serverTimestampMs = next.scheduledStartAtMs ?? nowMs;
          break;
        }
        const prevTrack = next.history.find((h) => h.id !== next.currentTrack?.id);
        if (prevTrack) {
          startTrack(prevTrack, 0, true);
        } else if (next.currentTrack) {
          next.positionMs = 0;
          next.serverTimestampMs = nowMs;
        } else {
          return { state: current, changed: false };
        }
        break;
      }

      case 'QUEUE_ADD': {
        if (!payload.track) throw new AppError('Track is required to add to queue', 400, 'MISSING_TRACK');
        if (next.queue.length >= config.maxQueuePerRoom) {
          throw new AppError('Shared queue is full', 400, 'QUEUE_FULL');
        }
        const item: QueueItem = {
          ...payload.track,
          queueItemId: `q-${nowMs}-${Math.random().toString(36).slice(2, 7)}`,
          orderIndex: next.queue.length,
          addedBy: actor.userId,
          addedByName: actor.displayName,
          addedAtMs: nowMs,
        };
        next.queue.push(item);
        break;
      }

      case 'QUEUE_REMOVE': {
        if (!payload.queueItemId) throw new AppError('queueItemId is required', 400, 'MISSING_ID');
        next.queue = next.queue
          .filter((q) => q.queueItemId !== payload.queueItemId)
          .map((q, idx) => ({ ...q, orderIndex: idx }));
        break;
      }

      case 'QUEUE_REORDER': {
        if (!Array.isArray(payload.orderedIds)) {
          throw new AppError('orderedIds array is required', 400, 'INVALID_ORDER');
        }
        const map = new Map(next.queue.map((q) => [q.queueItemId, q]));
        const reordered: QueueItem[] = [];
        for (const id of payload.orderedIds) {
          const item = map.get(id);
          if (item) {
            reordered.push(item);
            map.delete(id);
          }
        }
        for (const leftover of map.values()) reordered.push(leftover);
        next.queue = reordered.map((q, idx) => ({ ...q, orderIndex: idx }));
        break;
      }

      case 'REPEAT_CHANGED': {
        const mode: RepeatMode = payload.repeatMode ?? (
          next.repeatMode === 'off' ? 'all' : next.repeatMode === 'all' ? 'one' : 'off'
        );
        next.repeatMode = mode;
        break;
      }

      case 'SHUFFLE_CHANGED': {
        next.shuffle = typeof payload.shuffle === 'boolean' ? payload.shuffle : !next.shuffle;
        break;
      }

      case 'SLEEP_TIMER_UPDATED': {
        if (!payload.sleepMinutes || payload.sleepMinutes <= 0) {
          next.sleepTimerEndsAtMs = null;
          next.sleepTimerMinutes = null;
          next.sleepTimerSetBy = null;
        } else {
          const mins = Math.min(240, Math.max(1, Math.round(payload.sleepMinutes)));
          next.sleepTimerEndsAtMs = nowMs + mins * 60_000;
          next.sleepTimerMinutes = mins;
          next.sleepTimerSetBy = actor.displayName;
        }
        break;
      }

      default:
        return { state: current, changed: false };
    }

    next.version = current.version + 1;
    next.lastAction = {
      type: payload.type,
      userId: actor.userId,
      displayName: actor.displayName,
      atMs: nowMs,
      detail: staleVersion ? 'Resolved against latest server state' : undefined,
    };

    return { state: next, changed: true };
  }

  upsertParticipant(state: RoomPlaybackState, presence: PartnerPresence): RoomPlaybackState {
    const existing = state.participants.filter((p) => p.userId !== presence.userId);
    return {
      ...state,
      participants: [...existing, presence],
    };
  }
}

export const syncEngine = new SyncEngine();
