import { useRoom } from '../context/RoomContext';

/** Thin semantic hook over RoomContext for clean player components. */
export function useMusicPlayer() {
  const r = useRoom();
  return {
    track: r.state?.currentTrack || null,
    status: r.state?.status || 'idle',
    isPlaying: r.state?.status === 'playing',
    positionMs: r.positionMs,
    durationMs: r.durationMs,
    volume: r.volume,
    muted: r.muted,
    repeatMode: r.state?.repeatMode || 'off',
    shuffle: Boolean(r.state?.shuffle),
    controlLocked: Boolean(r.state?.controlLocked),
    playTrack: r.playTrack,
    togglePlayPause: r.togglePlayPause,
    seekTo: r.seekTo,
    nextTrack: r.nextTrack,
    prevTrack: r.prevTrack,
    setRepeatMode: r.setRepeatMode,
    toggleShuffle: r.toggleShuffle,
    toggleControlLock: r.toggleControlLock,
    setLocalVolume: r.setLocalVolume,
    toggleMute: r.toggleMute,
    getFrequencyData: r.getFrequencyData,
    autoplayBlocked: r.autoplayBlocked,
    unlockAutoplay: r.unlockAutoplay,
    playbackError: r.playbackError,
  };
}
