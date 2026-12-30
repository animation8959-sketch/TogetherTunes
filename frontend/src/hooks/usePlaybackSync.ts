import { useRoom } from '../context/RoomContext';

/** Exposes real-time room sync status, partner presence, and drift diagnostics. */
export function usePlaybackSync() {
  const r = useRoom();
  return {
    connected: r.connected,
    reconnecting: r.reconnecting,
    room: r.room,
    participants: r.state?.participants || [],
    lastAction: r.state?.lastAction || null,
    diagnostics: r.diagnostics,
    sleepTimerEndsAtMs: r.state?.sleepTimerEndsAtMs || null,
    sleepTimerSetBy: r.state?.sleepTimerSetBy || null,
  };
}
