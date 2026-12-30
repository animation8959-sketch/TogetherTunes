import crypto from 'crypto';
import { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';
import { ReactionEvent, ReactionType, SyncCommandPayload } from '../../../shared/types/index.js';
import { config } from '../config.js';
import { store } from '../db/store.js';
import { verifyJwt } from '../middleware/auth.js';
import { AppError } from '../music-engine/ErrorRecoveryService.js';
import { syncEngine } from '../music-engine/synchronization/SyncEngine.js';

interface SocketUser {
  id: string;
  email: string;
  displayName: string;
  city?: string;
}

const VALID_REACTIONS = new Set<ReactionType>(['love', 'emotional', 'amazing', 'beautiful', 'funny', 'favourite']);

export function attachRoomSocket(httpServer: HttpServer): Server {
  const io = new Server(httpServer, {
    cors: {
      origin: config.corsOrigins.includes('*') ? true : config.corsOrigins,
      credentials: true,
    },
    pingInterval: 15_000,
    pingTimeout: 10_000,
  });

  // Authenticate every WebSocket connection with JWT
  io.use((socket, next) => {
    const token =
      (socket.handshake.auth?.token as string | undefined) ||
      (typeof socket.handshake.headers.authorization === 'string'
        ? socket.handshake.headers.authorization.replace(/^Bearer\s+/i, '')
        : undefined);
    if (!token) {
      next(new Error('Authentication token required'));
      return;
    }
    const decoded = verifyJwt(token);
    if (!decoded) {
      next(new Error('Invalid or expired authentication token'));
      return;
    }
    const user = store.findUserById(decoded.id);
    if (!user) {
      next(new Error('User account not found'));
      return;
    }
    socket.data.user = {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      city: user.city,
    } satisfies SocketUser;
    next();
  });

  const emitRoomState = (roomId: string, state = store.findRoomById(roomId)?.state) => {
    if (!state) return;
    io.to(`room:${roomId}`).emit('SYNC_STATE', {
      ...state,
      positionMs: syncEngine.computePositionMs(state),
      serverTimestampMs: Date.now(),
    });
  };

  // Bounded idempotency cache to ignore retried duplicate commands (e.g. flaky mobile reconnects)
  const seenCommandIds = new Set<string>();
  const rememberCommandId = (id?: string): boolean => {
    if (!id) return false;
    if (seenCommandIds.has(id)) return true;
    seenCommandIds.add(id);
    if (seenCommandIds.size > 2000) {
      const oldest = seenCommandIds.values().next().value;
      if (oldest !== undefined) seenCommandIds.delete(oldest);
    }
    return false;
  };

  // Periodic sleep-timer watcher across all active rooms
  const sleepInterval = setInterval(() => {
    for (const socket of io.sockets.sockets.values()) {
      const roomId = socket.data.roomId as string | undefined;
      if (!roomId) continue;
      const room = store.findRoomById(roomId);
      if (!room) continue;
      const checked = syncEngine.checkSleepTimer(room.state);
      if (checked.changed) {
        store.saveRoomState(roomId, checked.state);
        emitRoomState(roomId, checked.state);
      }
    }
  }, 1500);
  sleepInterval.unref();

  io.on('connection', (socket: Socket) => {
    const user = socket.data.user as SocketUser;

    // Multi-sample NTP-style clock offset ping
    socket.on('SYNC_PING', (clientSentMs: number, ack?: (data: any) => void) => {
      const serverTimeMs = Date.now();
      if (typeof ack === 'function') {
        ack({ clientSentMs, serverTimeMs });
      }
    });

    socket.on('JOIN_ROOM', (payload: { roomId: string; timezone?: string }, ack?: (res: any) => void) => {
      const room = store.findRoomById(payload?.roomId);
      if (!room) {
        ack?.({ ok: false, error: 'Room not found' });
        return;
      }
      if (!room.memberIds.includes(user.id)) {
        ack?.({ ok: false, error: 'Not authorized to join this private room' });
        return;
      }

      // Leave previous room cleanly if switching
      if (socket.data.roomId && socket.data.roomId !== room.id) {
        socket.leave(`room:${socket.data.roomId}`);
      }

      socket.join(`room:${room.id}`);
      socket.data.roomId = room.id;

      const updated = syncEngine.upsertParticipant(room.state, {
        userId: user.id,
        displayName: user.displayName,
        city: user.city,
        timezone: typeof payload?.timezone === 'string' ? payload.timezone.slice(0, 64) : undefined,
        online: true,
        isReady: false,
        lastSeenAt: new Date().toISOString(),
      });
      store.saveRoomState(room.id, updated);
      emitRoomState(room.id, updated);
      ack?.({ ok: true, state: updated, serverTimeMs: Date.now() });
    });

    socket.on('LEAVE_ROOM', (payload: { roomId?: string }) => {
      const roomId = payload?.roomId || socket.data.roomId;
      if (!roomId) return;
      socket.leave(`room:${roomId}`);
      socket.data.roomId = undefined;
      const room = store.findRoomById(roomId);
      if (room) {
        const updated = syncEngine.upsertParticipant(room.state, {
          userId: user.id,
          displayName: user.displayName,
          city: user.city,
          online: false,
          isReady: false,
          lastSeenAt: new Date().toISOString(),
        });
        store.saveRoomState(roomId, updated);
        emitRoomState(roomId, updated);
      }
    });

    // Client readiness & telemetry reporting (powers drift diagnostics in UI)
    socket.on('CLIENT_READY', (data: { roomId: string; isReady: boolean; rttMs?: number; driftMs?: number }) => {
      const room = store.findRoomById(data?.roomId);
      if (!room || !room.memberIds.includes(user.id)) return;
      const existing = room.state.participants.find((p) => p.userId === user.id);
      const updated = syncEngine.upsertParticipant(room.state, {
        userId: user.id,
        displayName: user.displayName,
        city: user.city,
        online: true,
        isReady: Boolean(data.isReady),
        rttMs: typeof data.rttMs === 'number' ? Math.round(data.rttMs) : existing?.rttMs,
        driftMs: typeof data.driftMs === 'number' ? Math.round(data.driftMs) : existing?.driftMs,
        lastSeenAt: new Date().toISOString(),
      });
      store.saveRoomState(room.id, updated);
      io.to(`room:${room.id}`).emit('PARTICIPANTS_UPDATED', { participants: updated.participants });
    });

    // Unified authoritative playback command handler
    socket.on('SYNC_COMMAND', (payload: SyncCommandPayload, ack?: (res: any) => void) => {
      if (rememberCommandId(payload?.commandId)) {
        const roomExisting = payload?.roomId ? store.findRoomById(payload.roomId) : undefined;
        ack?.({ ok: true, deduplicated: true, version: roomExisting?.state.version ?? 0 });
        return;
      }
      const roomId = payload?.roomId || socket.data.roomId;
      const room = roomId ? store.findRoomById(roomId) : undefined;
      if (!room) {
        socket.emit('SYNC_ERROR', { message: 'Room not found' });
        ack?.({ ok: false, error: 'Room not found' });
        return;
      }
      if (!room.memberIds.includes(user.id)) {
        socket.emit('SYNC_ERROR', { message: 'Unauthorized room access' });
        ack?.({ ok: false, error: 'Unauthorized' });
        return;
      }

      try {
        const result = syncEngine.applyCommand(room.state, { ...payload, roomId: room.id }, {
          userId: user.id,
          displayName: user.displayName,
        });
        if (result.changed) {
          store.saveRoomState(room.id, result.state);
          emitRoomState(room.id, result.state);
        }
        ack?.({ ok: true, version: result.state.version });
      } catch (err: any) {
        const msg = err instanceof AppError ? err.message : 'Unable to apply playback command';
        socket.emit('SYNC_ERROR', { message: msg, code: err?.code || 'SYNC_ERROR' });
        ack?.({ ok: false, error: msg });
      }
    });

    // Interactive reactions (never interrupts playback)
    socket.on('REACTION', (payload: { roomId: string; reaction: ReactionType; trackId?: string; positionMs?: number }) => {
      const roomId = payload?.roomId || socket.data.roomId;
      if (!roomId || !VALID_REACTIONS.has(payload?.reaction)) return;
      const room = store.findRoomById(roomId);
      if (!room || !room.memberIds.includes(user.id)) return;
      const evt: ReactionEvent = {
        id: crypto.randomUUID(),
        roomId: room.id,
        userId: user.id,
        displayName: user.displayName,
        reaction: payload.reaction,
        trackId: payload.trackId,
        positionMs: payload.positionMs,
        atMs: Date.now(),
      };
      io.to(`room:${room.id}`).emit('REACTION_RECEIVED', evt);
    });

    // Gentle "Thinking of you" presence nudge (never interrupts audio)
    socket.on('NUDGE', (payload: { roomId?: string }) => {
      const roomId = payload?.roomId || socket.data.roomId;
      if (!roomId) return;
      const room = store.findRoomById(roomId);
      if (!room || !room.memberIds.includes(user.id)) return;
      socket.to(`room:${room.id}`).emit('NUDGE_RECEIVED', {
        id: crypto.randomUUID(),
        senderId: user.id,
        senderName: user.displayName,
        atMs: Date.now(),
      });
    });

    socket.on('disconnect', () => {
      const roomId = socket.data.roomId as string | undefined;
      if (!roomId) return;
      const room = store.findRoomById(roomId);
      if (!room) return;
      const updated = syncEngine.upsertParticipant(room.state, {
        userId: user.id,
        displayName: user.displayName,
        city: user.city,
        online: false,
        isReady: false,
        lastSeenAt: new Date().toISOString(),
      });
      store.saveRoomState(roomId, updated);
      emitRoomState(roomId, updated);
    });
  });

  return io;
}
