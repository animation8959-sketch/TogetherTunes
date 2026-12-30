import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import {
  NormalizedTrack,
  ReactionEvent,
  ReactionType,
  RepeatMode,
  RoomPlaybackState,
  SyncDiagnostics,
  SyncEventType,
} from '@shared/types';
import { apiFetch, getActiveRoomId, getServerUrl, getToken, setActiveRoomId } from '../services/api';
import { PlaybackController } from '../services/playback/PlaybackController';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

export interface ActiveRoomMeta {
  id: string;
  code: string;
  name: string;
  isPrivate: boolean;
  maxMembers: number;
}

interface FloatingReaction extends ReactionEvent {
  xPercent: number;
}

interface RoomCtx {
  connected: boolean;
  reconnecting: boolean;
  room: ActiveRoomMeta | null;
  state: RoomPlaybackState | null;
  positionMs: number;
  durationMs: number;
  volume: number;
  muted: boolean;
  autoplayBlocked: boolean;
  playbackError: string | null;
  diagnostics: SyncDiagnostics;
  reactions: FloatingReaction[];
  joinRoomById: (roomId: string) => Promise<void>;
  joinRoomByCode: (code: string) => Promise<ActiveRoomMeta>;
  createRoom: (name: string, maxMembers?: number) => Promise<ActiveRoomMeta>;
  leaveRoom: () => void;
  sendCommand: (type: SyncEventType, extra?: Record<string, any>) => void;
  playTrack: (track: NormalizedTrack, startPosMs?: number) => void;
  togglePlayPause: () => void;
  seekTo: (positionMs: number) => void;
  nextTrack: () => void;
  prevTrack: () => void;
  addToQueue: (track: NormalizedTrack) => void;
  removeFromQueue: (queueItemId: string) => void;
  reorderQueue: (orderedIds: string[]) => void;
  setRepeatMode: (mode: RepeatMode) => void;
  toggleShuffle: () => void;
  toggleControlLock: () => void;
  setSleepTimer: (minutes: number | null) => void;
  setLocalVolume: (vol: number) => void;
  toggleMute: () => void;
  sendReaction: (reaction: ReactionType) => void;
  sendNudge: () => void;
  unlockAutoplay: () => void;
  getFrequencyData: () => Uint8Array | null;
}

const RoomContext = createContext<RoomCtx | null>(null);

const EMPTY_DIAG: SyncDiagnostics = {
  rttMs: 0,
  clockOffsetMs: 0,
  driftMs: 0,
  correctionMode: 'none',
  playbackRate: 1,
  stateVersion: 0,
  adapter: 'none',
  bufferHealth: 0,
  samples: 0,
  lastSyncAtMs: 0,
};

export function RoomProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { notify } = useToast();
  const socketRef = useRef<Socket | null>(null);
  const controllerRef = useRef<PlaybackController | null>(null);
  const stateRef = useRef<RoomPlaybackState | null>(null);
  const roomRef = useRef<ActiveRoomMeta | null>(null);
  const settingsRef = useRef(user?.settings);

  const [connected, setConnected] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [room, setRoom] = useState<ActiveRoomMeta | null>(null);
  const [state, setState] = useState<RoomPlaybackState | null>(null);
  const [positionMs, setPositionMs] = useState(0);
  const [durationMs, setDurationMs] = useState(0);
  const [volume, setVolume] = useState(0.85);
  const [muted, setMuted] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [diagnostics, setDiagnostics] = useState<SyncDiagnostics>(EMPTY_DIAG);
  const [reactions, setReactions] = useState<FloatingReaction[]>([]);

  useEffect(() => {
    settingsRef.current = user?.settings;
  }, [user?.settings]);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    roomRef.current = room;
  }, [room]);

  // Initialize unified PlaybackController once
  useEffect(() => {
    const controller = new PlaybackController({
      onStatusChange: () => {
        setPlaybackError(null);
      },
      onReady: () => {
        if (roomRef.current && socketRef.current?.connected) {
          socketRef.current.emit('CLIENT_READY', {
            roomId: roomRef.current.id,
            isReady: true,
            rttMs: controller.clock.getRttMs(),
            driftMs: controller.getDiagnostics().driftMs,
          });
        }
      },
      onEnded: () => {
        const active = roomRef.current;
        const st = stateRef.current;
        if (active && st?.status === 'playing' && socketRef.current?.connected) {
          socketRef.current.emit('SYNC_COMMAND', {
            roomId: active.id,
            type: 'NEXT',
            expectedVersion: st.version,
            clientTimestampMs: Date.now(),
          });
        }
      },
      onError: (msg) => {
        if (msg.toLowerCase().includes('tap play')) {
          setAutoplayBlocked(true);
        } else {
          setPlaybackError(msg);
          notify(msg, 'coral');
        }
      },
    });
    controllerRef.current = controller;
    return () => {
      controller.destroy();
      controllerRef.current = null;
    };
  }, [notify]);

  // Continuous drift & UI progress monitor (never triggers React spam)
  useEffect(() => {
    const timer = setInterval(() => {
      const ctrl = controllerRef.current;
      const st = stateRef.current;
      if (!ctrl || !st) return;

      if (st.currentTrack && st.status === 'playing') {
        const serverNow = ctrl.clock.serverNowMs();
        const anchor = st.scheduledStartAtMs && serverNow < st.scheduledStartAtMs
          ? st.scheduledStartAtMs
          : st.serverTimestampMs;
        const expected = st.positionMs + Math.max(0, serverNow - anchor);
        ctrl.correctDrift(expected, settingsRef.current?.driftThresholdMs ?? 250);
        ctrl.applySleepFade(st, settingsRef.current?.autoFadeSleep ?? true);
      }

      const pos = ctrl.getPositionMs();
      const dur = ctrl.getDurationMs() || st.currentTrack?.durationMs || 0;
      setPositionMs(pos > 0 ? pos : st.positionMs);
      setDurationMs(dur);
      setDiagnostics(ctrl.getDiagnostics());
    }, 500);
    return () => clearInterval(timer);
  }, []);

  const performClockBurst = useCallback((sock: Socket) => {
    const ctrl = controllerRef.current;
    if (!ctrl) return;
    // Take 3 rapid pings to converge NTP median offset quickly
    for (let i = 0; i < 3; i++) {
      setTimeout(() => {
        const sent = Date.now();
        sock.emit('SYNC_PING', sent, (res: { serverTimeMs: number } | undefined) => {
          if (res?.serverTimeMs) ctrl.clock.addSample(sent, res.serverTimeMs, Date.now());
        });
      }, i * 180);
    }
  }, []);

  // Connect authenticated Socket.IO client
  useEffect(() => {
    if (!user) {
      socketRef.current?.disconnect();
      socketRef.current = null;
      setConnected(false);
      setRoom(null);
      setState(null);
      return;
    }

    const token = getToken();
    const sock = io(getServerUrl() || undefined, {
      auth: { token },
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1000,
    });
    socketRef.current = sock;

    sock.on('connect', () => {
      setConnected(true);
      setReconnecting(false);
      performClockBurst(sock);
      const savedRoomId = getActiveRoomId();
      if (savedRoomId) {
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
        sock.emit('JOIN_ROOM', { roomId: savedRoomId, timezone: tz }, (res: any) => {
          if (res?.ok && res.state) {
            setState(res.state);
            controllerRef.current?.applyServerState(
              res.state,
              settingsRef.current?.driftThresholdMs ?? 250,
              settingsRef.current?.autoFadeSleep ?? true,
            );
          }
        });
      }
    });

    sock.on('disconnect', () => {
      setConnected(false);
      setReconnecting(true);
    });

    sock.on('SYNC_STATE', (nextState: RoomPlaybackState) => {
      setState(nextState);
      controllerRef.current?.applyServerState(
        nextState,
        settingsRef.current?.driftThresholdMs ?? 250,
        settingsRef.current?.autoFadeSleep ?? true,
      );
    });

    sock.on('PARTICIPANTS_UPDATED', ({ participants }: { participants: RoomPlaybackState['participants'] }) => {
      setState((prev) => (prev ? { ...prev, participants } : prev));
    });

    sock.on('REACTION_RECEIVED', (evt: ReactionEvent) => {
      const floating: FloatingReaction = {
        ...evt,
        xPercent: 18 + Math.random() * 64,
      };
      setReactions((prev) => [...prev.slice(-14), floating]);
      setTimeout(() => {
        setReactions((prev) => prev.filter((r) => r.id !== evt.id));
      }, 2800);
    });

    sock.on('DEDICATION_RECEIVED', (ded: { senderName: string; track?: { title?: string } }) => {
      notify(`${ded.senderName} dedicated "${ded.track?.title || 'a song'}" to you`, 'coral');
    });

    sock.on('NUDGE_RECEIVED', (evt: { senderName: string }) => {
      notify(`♡ ${evt.senderName} is thinking of you`, 'coral');
    });

    sock.on('SYNC_ERROR', (err: { message?: string }) => {
      if (err?.message) notify(err.message, 'ochre');
    });

    const pingLoop = setInterval(() => {
      if (sock.connected) {
        const sent = Date.now();
        sock.emit('SYNC_PING', sent, (res: { serverTimeMs: number } | undefined) => {
          if (res?.serverTimeMs) {
            controllerRef.current?.clock.addSample(sent, res.serverTimeMs, Date.now());
          }
        });
      }
    }, 15_000);

    return () => {
      clearInterval(pingLoop);
      sock.disconnect();
    };
  }, [user, performClockBurst, notify]);

  const joinRoomById = useCallback(async (roomId: string) => {
    const res = await apiFetch<{ room: ActiveRoomMeta; state: RoomPlaybackState }>(`/api/rooms/${roomId}`);
    setRoom(res.room);
    setState(res.state);
    setActiveRoomId(res.room.id);
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    socketRef.current?.emit('JOIN_ROOM', { roomId: res.room.id, timezone: tz });
    controllerRef.current?.applyServerState(res.state);
  }, []);

  const joinRoomByCode = useCallback(async (code: string) => {
    const res = await apiFetch<{ room: ActiveRoomMeta; state: RoomPlaybackState }>('/api/rooms/join', {
      method: 'POST',
      body: JSON.stringify({ code }),
    });
    setRoom(res.room);
    setState(res.state);
    setActiveRoomId(res.room.id);
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    socketRef.current?.emit('JOIN_ROOM', { roomId: res.room.id, timezone: tz });
    controllerRef.current?.applyServerState(res.state);
    return res.room;
  }, []);

  const createRoom = useCallback(async (name: string, maxMembers = 2) => {
    const res = await apiFetch<{ room: ActiveRoomMeta; state: RoomPlaybackState }>('/api/rooms', {
      method: 'POST',
      body: JSON.stringify({ name, maxMembers, isPrivate: true }),
    });
    setRoom(res.room);
    setState(res.state);
    setActiveRoomId(res.room.id);
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    socketRef.current?.emit('JOIN_ROOM', { roomId: res.room.id, timezone: tz });
    return res.room;
  }, []);

  const leaveRoom = useCallback(() => {
    if (roomRef.current) {
      socketRef.current?.emit('LEAVE_ROOM', { roomId: roomRef.current.id });
    }
    setActiveRoomId(null);
    setRoom(null);
    setState(null);
    controllerRef.current?.destroy();
  }, []);

  const sendCommand = useCallback((type: SyncEventType, extra: Record<string, any> = {}) => {
    const activeRoom = roomRef.current;
    if (!activeRoom || !socketRef.current?.connected) {
      notify('Join or connect to a listening room first', 'ochre');
      return;
    }
    const commandId = `${user?.id || 'u'}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    socketRef.current.emit('SYNC_COMMAND', {
      roomId: activeRoom.id,
      commandId,
      type,
      expectedVersion: stateRef.current?.version,
      clientTimestampMs: Date.now(),
      ...extra,
    });
  }, [notify, user?.id]);

  const playTrack = useCallback((track: NormalizedTrack, startPosMs = 0) => {
    setAutoplayBlocked(false);
    sendCommand('SONG_CHANGED', { track, positionMs: startPosMs });
  }, [sendCommand]);

  const togglePlayPause = useCallback(() => {
    setAutoplayBlocked(false);
    const st = stateRef.current;
    if (!st) return;
    if (st.status === 'playing') sendCommand('PAUSE');
    else if (st.currentTrack) sendCommand('RESUME');
    else if (st.queue.length > 0) sendCommand('PLAY');
  }, [sendCommand]);

  const seekTo = useCallback((pos: number) => sendCommand('SEEK', { positionMs: Math.round(pos) }), [sendCommand]);
  const nextTrack = useCallback(() => sendCommand('NEXT'), [sendCommand]);
  const prevTrack = useCallback(() => sendCommand('PREVIOUS'), [sendCommand]);
  const addToQueue = useCallback((track: NormalizedTrack) => {
    sendCommand('QUEUE_ADD', { track });
    notify(`Added "${track.title}" to shared queue`, 'sage');
  }, [sendCommand, notify]);
  const removeFromQueue = useCallback((queueItemId: string) => sendCommand('QUEUE_REMOVE', { queueItemId }), [sendCommand]);
  const reorderQueue = useCallback((orderedIds: string[]) => sendCommand('QUEUE_REORDER', { orderedIds }), [sendCommand]);
  const setRepeatMode = useCallback((repeatMode: RepeatMode) => sendCommand('REPEAT_CHANGED', { repeatMode }), [sendCommand]);
  const toggleShuffle = useCallback(() => sendCommand('SHUFFLE_CHANGED', { shuffle: !stateRef.current?.shuffle }), [sendCommand]);
  const toggleControlLock = useCallback(() => sendCommand('CONTROL_LOCK_CHANGED', { controlLocked: !stateRef.current?.controlLocked }), [sendCommand]);
  const setSleepTimer = useCallback((sleepMinutes: number | null) => sendCommand('SLEEP_TIMER_UPDATED', { sleepMinutes }), [sendCommand]);

  const setLocalVolume = useCallback((vol: number) => {
    setVolume(vol);
    controllerRef.current?.setLocalVolume(vol);
  }, []);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      controllerRef.current?.setMuted(next);
      return next;
    });
  }, []);

  const sendReaction = useCallback((reaction: ReactionType) => {
    if (!roomRef.current || !socketRef.current?.connected) return;
    socketRef.current.emit('REACTION', {
      roomId: roomRef.current.id,
      reaction,
      trackId: stateRef.current?.currentTrack?.id,
      positionMs,
    });
  }, [positionMs]);

  const sendNudge = useCallback(() => {
    if (!roomRef.current || !socketRef.current?.connected) return;
    socketRef.current.emit('NUDGE', { roomId: roomRef.current.id });
    notify('Sent a warm nudge ♡', 'sage');
  }, [notify]);

  const unlockAutoplay = useCallback(() => {
    setAutoplayBlocked(false);
    if (stateRef.current) {
      controllerRef.current?.applyServerState(stateRef.current);
    }
  }, []);

  const getFrequencyData = useCallback(() => controllerRef.current?.getFrequencyData() || null, []);

  // Rehydrate saved room metadata on reload
  useEffect(() => {
    if (!user) return;
    const saved = getActiveRoomId();
    if (saved && !roomRef.current) {
      apiFetch<{ room: ActiveRoomMeta; state: RoomPlaybackState }>(`/api/rooms/${saved}`)
        .then((res) => {
          setRoom(res.room);
          setState(res.state);
        })
        .catch(() => setActiveRoomId(null));
    }
  }, [user]);

  return (
    <RoomContext.Provider
      value={{
        connected,
        reconnecting,
        room,
        state,
        positionMs,
        durationMs,
        volume,
        muted,
        autoplayBlocked,
        playbackError,
        diagnostics,
        reactions,
        joinRoomById,
        joinRoomByCode,
        createRoom,
        leaveRoom,
        sendCommand,
        playTrack,
        togglePlayPause,
        seekTo,
        nextTrack,
        prevTrack,
        addToQueue,
        removeFromQueue,
        reorderQueue,
        setRepeatMode,
        toggleShuffle,
        toggleControlLock,
        setSleepTimer,
        setLocalVolume,
        toggleMute,
        sendReaction,
        sendNudge,
        unlockAutoplay,
        getFrequencyData,
      }}
    >
      {children}
    </RoomContext.Provider>
  );
}

export function useRoom() {
  const ctx = useContext(RoomContext);
  if (!ctx) throw new Error('useRoom must be used inside RoomProvider');
  return ctx;
}
