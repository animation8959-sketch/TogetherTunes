import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle, ChevronDown, Heart, Lock, Mail, MessageSquareText, Pause, Play,
  Repeat, Repeat1, RotateCcw, Shuffle, SkipBack, SkipForward, Unlock, Volume2, VolumeX,
} from 'lucide-react';
import { CircularProgressRing } from '../components/player/CircularProgressRing';
import { ReactionBar } from '../components/player/ReactionOverlay';
import { SyncDiagnostics } from '../components/player/SyncDiagnostics';
import { WaveformPlayer } from '../components/waveform/WaveformPlayer';
import { LiveLyricsPanel } from '../components/lyrics/LiveLyricsPanel';
import { useAuth } from '../context/AuthContext';
import { useRoom } from '../context/RoomContext';
import { useToast } from '../context/ToastContext';
import { useSubtitles } from '../hooks/useSubtitles';
import { apiFetch } from '../services/api';
import { formatTimeMs } from '../services/playback/SubtitleController';

/**
 * Reference Screen 02. NOW PLAYING
 * Immersive Deep Teal background, circular artwork with Ochre progress arc,
 * serif italic title, Ochre Play/Pause CTA, local volume, reactions & live lyrics.
 */
export function PlayerPage() {
  const { user } = useAuth();
  const { notify } = useToast();
  const nav = useNavigate();
  const {
    room, state, positionMs, durationMs, volume, muted, diagnostics, playbackError,
    togglePlayPause, seekTo, nextTrack, prevTrack, setRepeatMode, toggleShuffle,
    toggleControlLock, setLocalVolume, toggleMute, unlockAutoplay,
  } = useRoom();

  const track = state?.currentTrack || null;
  const isPlaying = state?.status === 'playing';
  const progress = durationMs > 0 ? Math.min(1, positionMs / durationMs) : 0;
  const [showLyrics, setShowLyrics] = useState(false);
  const [showDiag, setShowDiag] = useState(Boolean(user?.settings.showDiagnostics));
  const [faved, setFaved] = useState(false);

  const sub = useSubtitles(track, positionMs);

  const handleToggleFav = async () => {
    if (!track) return;
    try {
      const res = await apiFetch<{ favourited: boolean }>('/api/favourites/toggle', {
        method: 'POST',
        body: JSON.stringify({ track }),
      });
      setFaved(res.favourited);
      notify(res.favourited ? 'Saved to favourites' : 'Removed from favourites', 'coral');
    } catch (err: any) {
      notify(err?.message || 'Could not update favourite', 'ochre');
    }
  };

  const cycleRepeat = () => {
    const next = state?.repeatMode === 'off' ? 'all' : state?.repeatMode === 'all' ? 'one' : 'off';
    setRepeatMode(next);
  };

  return (
    <div className="max-w-2xl mx-auto text-ivory space-y-6 pb-8">
      {/* Top Bar */}
      <div className="flex items-center justify-between">
        <button onClick={() => nav(-1)} className="p-2 rounded-full hover:bg-ivory/10 transition" aria-label="Back">
          <ChevronDown className="w-6 h-6" />
        </button>
        <div className="text-center">
          <div className="text-[10px] uppercase tracking-[0.22em] text-ivory/65">Playing For Both</div>
          <div className="text-xs font-medium text-ivory/90 mt-0.5">
            {room ? `${room.name} ♡` : 'Solo preview — join a room to sync'}
          </div>
        </div>
        <button
          onClick={toggleControlLock}
          className={`p-2.5 rounded-full border transition ${
            state?.controlLocked
              ? 'bg-ochre text-ink border-ochre'
              : 'bg-teal-card/60 text-ivory border-ivory/15 hover:bg-teal'
          }`}
          title={state?.controlLocked ? `Locked by ${state.lockedBy || 'partner'} — click to unlock` : 'Lock playback controls'}
        >
          {state?.controlLocked ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
        </button>
      </div>

      {/* Circular Artwork + Progress Arc */}
      <motion.div
        key={track?.id || 'empty'}
        initial={{ opacity: 0.7, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.35, ease: 'easeOut' }}
        className="flex justify-center py-2"
      >
        <CircularProgressRing
          artworkUrl={track?.artworkUrl}
          title={track?.title}
          progress={progress}
          isPlaying={isPlaying}
          onSeekRatio={(ratio) => durationMs > 0 && seekTo(ratio * durationMs)}
        />
      </motion.div>

      {/* Inline Recoverable Playback Error Banner */}
      {playbackError && (
        <div className="rounded-2xl bg-coral-deep/90 border border-ivory/20 px-4 py-3 text-xs text-ivory flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span className="truncate">{playbackError}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button onClick={unlockAutoplay} className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-ivory text-teal font-semibold">
              <RotateCcw className="w-3 h-3" /> Retry
            </button>
            <button onClick={nextTrack} className="px-3 py-1 rounded-full bg-teal-cta text-ivory font-semibold">
              Skip
            </button>
          </div>
        </div>
      )}

      {/* Track Title + Times */}
      <div className="space-y-3">
        <div className="flex items-center justify-between text-xs font-mono text-ivory/75 px-2">
          <span>{formatTimeMs(positionMs)}</span>
          <button
            onClick={() => setShowDiag((v) => !v)}
            className="text-[10px] px-2 py-0.5 rounded-full bg-ivory/10 hover:bg-ivory/20 transition"
          >
            {Math.abs(diagnostics.driftMs) < 120 ? '● In Sync' : `Δ ${diagnostics.driftMs}ms`}
          </button>
          <span>{formatTimeMs(durationMs)}</span>
        </div>

        <div className="text-center px-4">
          <h1 className="font-serif italic text-3xl sm:text-4xl font-semibold tracking-tight truncate">
            {track?.title || 'No song selected yet'}
          </h1>
          <p className="text-sm text-ivory/75 mt-1 truncate">
            {track?.artist || 'Search or upload a track to start listening together'}
          </p>
        </div>
      </div>

      {/* Interactive WaveSurfer / Harmonic Waveform */}
      <div className="px-2">
        <WaveformPlayer
          trackId={track?.id}
          progressRatio={progress}
          onSeekRatio={(r) => durationMs > 0 && seekTo(r * durationMs)}
          dark
        />
      </div>

      {/* Equal Playback Controls with Ochre Center CTA */}
      <div className="flex items-center justify-center gap-5 sm:gap-7">
        <button
          onClick={toggleShuffle}
          className={`p-2 rounded-full transition ${state?.shuffle ? 'text-ochre-bright' : 'text-ivory/60 hover:text-ivory'}`}
          title="Shuffle"
        >
          <Shuffle className="w-5 h-5" />
        </button>
        <button onClick={prevTrack} className="p-2 text-ivory hover:text-ochre-bright transition" title="Previous">
          <SkipBack className="w-6 h-6 fill-current" />
        </button>
        <button
          onClick={togglePlayPause}
          className="w-16 h-16 rounded-full bg-ochre text-ink flex items-center justify-center shadow-glow hover:bg-ochre-bright active:scale-95 transition"
          aria-label={isPlaying ? 'Pause' : 'Play'}
        >
          {isPlaying ? <Pause className="w-7 h-7 fill-current" /> : <Play className="w-7 h-7 fill-current ml-0.5" />}
        </button>
        <button onClick={nextTrack} className="p-2 text-ivory hover:text-ochre-bright transition" title="Next">
          <SkipForward className="w-6 h-6 fill-current" />
        </button>
        <button
          onClick={cycleRepeat}
          className={`p-2 rounded-full transition ${state?.repeatMode !== 'off' ? 'text-ochre-bright' : 'text-ivory/60 hover:text-ivory'}`}
          title={`Repeat: ${state?.repeatMode || 'off'}`}
        >
          {state?.repeatMode === 'one' ? <Repeat1 className="w-5 h-5" /> : <Repeat className="w-5 h-5" />}
        </button>
      </div>

      {/* Local-Only Volume Control */}
      <div className="flex items-center gap-3 px-6 max-w-sm mx-auto">
        <button onClick={toggleMute} className="text-ivory/75 hover:text-ivory" title="Local mute (your device only)">
          {muted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
        </button>
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={muted ? 0 : volume}
          onChange={(e) => setLocalVolume(Number(e.target.value))}
          className="flex-1 accent-ochre h-1.5 cursor-pointer"
          aria-label="Local volume"
        />
        <span className="text-[10px] text-ivory/55 w-16 text-right">Local only</span>
      </div>

      {/* Bottom Action Pill matching screen 02 */}
      <div className="flex flex-wrap items-center justify-center gap-3">
        <div className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-teal-cta/90 border border-ivory/15">
          <button onClick={handleToggleFav} className={`p-1.5 rounded-full transition ${faved ? 'text-coral' : 'text-ivory/80 hover:text-coral'}`} title="Favourite">
            <Heart className={`w-5 h-5 ${faved ? 'fill-current' : ''}`} />
          </button>
          <button onClick={() => setShowLyrics((v) => !v)} className={`p-1.5 rounded-full transition ${showLyrics ? 'text-ochre-bright' : 'text-ivory/80 hover:text-ochre-bright'}`} title="Toggle Live Lyrics">
            <MessageSquareText className="w-5 h-5" />
          </button>
          <button onClick={() => nav('/dedicate')} className="p-1.5 rounded-full text-ivory/80 hover:text-coral transition" title="Dedicate this song">
            <Mail className="w-5 h-5" />
          </button>
        </div>
        <ReactionBar dark />
      </div>

      {showDiag && <SyncDiagnostics diag={diagnostics} dark />}

      {showLyrics && (
        <LiveLyricsPanel
          track={track}
          subtitles={sub.subtitles}
          activeMatch={sub.activeMatch}
          loading={sub.loading}
          activeJob={sub.activeJob}
          onSeekMs={seekTo}
          onGenerateWhisper={() => sub.generateWhisperCaptions()}
          onSaveEdits={(segs) => sub.saveEditedSubtitles(segs)}
          dark
        />
      )}
    </div>
  );
}
