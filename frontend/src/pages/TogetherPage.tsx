import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Copy, Heart, Lock, Music2, Pause, Play, Plus, Unlock, Volume2, VolumeX } from 'lucide-react';
import { PartnerWaveform } from '../components/waveform/PartnerWaveform';
import { SharedQueue } from '../components/queue/SharedQueue';
import { ReactionBar } from '../components/player/ReactionOverlay';
import { useAuth } from '../context/AuthContext';
import { useRoom } from '../context/RoomContext';
import { useToast } from '../context/ToastContext';

/**
 * Reference Screen 03. TOGETHER (SHARED LISTENING)
 * Sage Green LIVE TOGETHER badge, two circular partner avatars connected by
 * a live Coral waveform, current song card, Up Next queue with + Add Song.
 */
export function TogetherPage() {
  const { user } = useAuth();
  const { notify } = useToast();
  const nav = useNavigate();
  const {
    room, state, connected, muted, togglePlayPause, playTrack,
    removeFromQueue, reorderQueue, toggleControlLock, toggleMute, getFrequencyData, sendNudge,
  } = useRoom();

  if (!room) {
    return (
      <div className="max-w-lg mx-auto py-16 text-center space-y-5">
        <h1 className="font-serif text-3xl font-semibold">No active listening room</h1>
        <p className="text-sm text-ink-muted">Create a private room or join with your partner’s 6-character code to listen together in real time.</p>
        <div className="flex justify-center gap-3">
          <Link to="/create-room" className="px-6 py-3 rounded-full bg-teal text-ivory text-sm font-semibold">Create Room</Link>
          <Link to="/join-room" className="px-6 py-3 rounded-full border border-teal/30 bg-ivory-card text-teal text-sm font-semibold">Join Code</Link>
        </div>
      </div>
    );
  }

  const partner = state?.participants.find((p) => p.userId !== user?.id);
  const track = state?.currentTrack;
  const isPlaying = state?.status === 'playing';

  const copyInvite = async () => {
    const link = `${window.location.origin}/join-room?code=${room.code}`;
    try {
      await navigator.clipboard.writeText(link);
      notify(`Invite link copied! Code: ${room.code}`, 'sage');
    } catch {
      notify(`Share room code: ${room.code}`, 'sage');
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* Live Badge */}
      <div className="flex flex-col items-center text-center gap-2">
        <button
          onClick={copyInvite}
          className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-sage-soft text-sage-deep text-xs font-semibold tracking-wider uppercase hover:opacity-90 transition"
          title="Click to copy invite link"
        >
          <span className={`w-2 h-2 rounded-full ${connected ? 'bg-sage-deep animate-pulse' : 'bg-coral'}`} />
          {connected ? 'Live Together' : 'Reconnecting'} · {room.code}
          <Copy className="w-3.5 h-3.5 ml-1" />
        </button>

        <h1 className="font-serif italic text-3xl sm:text-4xl font-semibold text-ink mt-1">
          Listening Together <span className="text-coral">♡</span>
        </h1>
        <p className="text-xs sm:text-sm text-ink-muted">
          {partner
            ? `${user?.displayName} & ${partner.displayName} are listening to the same song`
            : `Waiting for your partner to join with code ${room.code}`}
        </p>
        {partner?.online && (typeof partner.rttMs === 'number' || typeof partner.driftMs === 'number') && (
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-ivory-card border border-ivory-line text-[10px] font-mono text-ink-muted">
            <span>{partner.isReady ? '● Ready' : '○ Buffering'}</span>
            {typeof partner.rttMs === 'number' && <span>RTT {partner.rttMs}ms</span>}
            {typeof partner.driftMs === 'number' && <span>Δ {partner.driftMs}ms</span>}
          </div>
        )}
      </div>

      {/* Dual Partner Avatars + Live Coral Waveform */}
      <PartnerWaveform
        meName={user?.displayName || 'You'}
        partner={partner}
        isPlaying={isPlaying}
        getFrequencyData={getFrequencyData}
      />

      {/* Current Track Card */}
      <button
        onClick={() => nav('/player')}
        className="w-full tt-paper-card rounded-3xl p-4 flex items-center gap-4 text-left hover:border-teal/40 transition"
      >
        {track?.artworkUrl ? (
          <img src={track.artworkUrl} alt={track.title} className="w-16 h-16 rounded-2xl object-cover shrink-0" />
        ) : (
          <div className="w-16 h-16 rounded-2xl bg-teal text-ochre-bright flex items-center justify-center shrink-0">
            <Music2 className="w-7 h-7" />
          </div>
        )}
        <div className="flex-1 min-w-0">
          <div className="text-[10px] uppercase tracking-widest text-teal font-semibold">
            {isPlaying ? 'Now Playing Together' : 'Paused Together'}
          </div>
          <div className="font-serif text-xl font-semibold text-ink truncate">
            {track?.title || 'Pick your first song'}
          </div>
          <div className="text-xs text-ink-muted truncate">{track?.artist || 'Tap "+ Add Song" to discover music'}</div>
        </div>
        <span className="text-coral text-xl">♥</span>
      </button>

      {/* Up Next Shared Queue */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-2xl font-semibold text-ink">
            Up Next <span className="text-base font-sans text-ink-muted font-normal">({state?.queue.length || 0})</span>
          </h2>
          <Link
            to="/search"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-coral-soft text-coral-deep text-xs font-semibold hover:bg-coral hover:text-ivory transition"
          >
            <Plus className="w-3.5 h-3.5" /> Add Song
          </Link>
        </div>
        <SharedQueue
          queue={state?.queue || []}
          onPlayNow={(item) => playTrack(item, 0)}
          onRemove={removeFromQueue}
          onReorder={reorderQueue}
        />
      </section>

      {/* Quick Control Bar matching screen 03 */}
      <div className="flex flex-col items-center gap-4 pt-2">
        <div className="flex items-center justify-center gap-6">
          <button
            onClick={toggleControlLock}
            className={`w-12 h-12 rounded-full border flex items-center justify-center transition ${
              state?.controlLocked
                ? 'bg-ochre text-ink border-ochre'
                : 'tt-paper-card text-teal hover:bg-ivory-line/50'
            }`}
            title={state?.controlLocked ? 'Unlock equal controls' : 'Lock playback controls'}
          >
            {state?.controlLocked ? <Lock className="w-5 h-5" /> : <Unlock className="w-5 h-5" />}
          </button>
          <button
            onClick={togglePlayPause}
            className="w-16 h-16 rounded-full bg-teal text-ivory flex items-center justify-center shadow-polaroid hover:bg-teal-cta active:scale-95 transition"
            aria-label={isPlaying ? 'Pause' : 'Play'}
          >
            {isPlaying ? <Pause className="w-7 h-7 fill-current" /> : <Play className="w-7 h-7 fill-current ml-0.5" />}
          </button>
          <button
            onClick={toggleMute}
            className="w-12 h-12 rounded-full tt-paper-card text-teal flex items-center justify-center hover:bg-ivory-line/50 transition"
            title="Mute local audio"
          >
            {muted ? <VolumeX className="w-5 h-5 text-coral" /> : <Volume2 className="w-5 h-5" />}
          </button>
        </div>
        <div className="flex items-center gap-3 flex-wrap justify-center">
          <ReactionBar />
          <button
            onClick={sendNudge}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-coral-soft text-coral-deep text-xs font-semibold border border-coral/30 hover:bg-coral hover:text-ivory transition"
            title="Send a gentle thinking-of-you nudge"
          >
            <Heart className="w-3.5 h-3.5 fill-current" />
            Thinking of you
          </button>
        </div>
      </div>
    </div>
  );
}
