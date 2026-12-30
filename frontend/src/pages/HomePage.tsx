import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bell, Clock, Heart, Headphones, Mail, Moon, Music2, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useRoom } from '../context/RoomContext';
import { apiFetch } from '../services/api';

interface PlaylistSummary {
  id: string;
  name: string;
  occasion: string;
  coverTone: string;
  tracks: any[];
}

/**
 * Reference Screen 01. HOME
 * Warm Ivory canvas, serif greeting, couple hero card, 4 quick-action tiles,
 * Our Playlists showcase grid.
 */
export function HomePage() {
  const { user } = useAuth();
  const { room, state } = useRoom();
  const nav = useNavigate();
  const [playlists, setPlaylists] = useState<PlaylistSummary[]>([]);

  useEffect(() => {
    const q = room ? `?roomId=${encodeURIComponent(room.id)}` : '';
    apiFetch<{ playlists: PlaylistSummary[] }>(`/api/playlists${q}`)
      .then((res) => setPlaylists(res.playlists))
      .catch(() => {});
  }, [room?.id]);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good Morning' : hour < 18 ? 'Good Afternoon' : 'Good Evening';
  const partner = state?.participants.find((p) => p.userId !== user?.id);

  const toneGradient: Record<string, string> = {
    teal: 'from-teal via-teal-deep to-teal-header',
    coral: 'from-coral via-coral-deep to-ochre',
    purple: 'from-purple via-purple-deep to-teal-deep',
    sage: 'from-sage via-sage-deep to-teal',
    ochre: 'from-ochre via-ochre-deep to-coral-deep',
  };

  return (
    <div className="space-y-7">
      {/* Header matching 01. HOME */}
      <div className="flex items-start justify-between">
        <div>
          <div className="font-serif italic text-xl text-teal font-semibold">TogetherTunes</div>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-ink mt-1 leading-tight">
            {greeting},<br />
            {user?.displayName}{partner ? ` & ${partner.displayName}` : ''} <span className="text-coral">♡</span>
          </h1>
        </div>
        <button
          onClick={() => nav('/dedicate')}
          className="p-2.5 rounded-full tt-paper-card text-teal hover:bg-coral-soft transition"
          title="Song Dedications"
        >
          <Bell className="w-5 h-5" />
        </button>
      </div>

      {/* Hero Couple Banner */}
      <div className="rounded-[28px] p-6 sm:p-8 bg-gradient-to-br from-coral-soft via-ivory-card to-sage-soft/50 border border-ivory-line shadow-soft flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="space-y-2 max-w-md">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sage-soft text-sage-deep text-[11px] font-semibold">
            <span className="w-1.5 h-1.5 rounded-full bg-sage-deep" />
            {room ? `In room: ${room.name}` : 'No active room yet'}
          </div>
          <h2 className="font-serif text-2xl font-semibold text-ink">
            {room ? `Code: ${room.code}` : 'Start a private listening session'}
          </h2>
          <p className="text-xs sm:text-sm text-ink-muted">
            {state?.currentTrack
              ? `Now playing "${state.currentTrack.title}" by ${state.currentTrack.artist}`
              : 'Invite your partner from any city and stay synchronized in real time.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          {room ? (
            <>
              <Link to="/together" className="px-5 py-2.5 rounded-full bg-teal text-ivory text-sm font-semibold hover:bg-teal-cta">
                Open Together Room
              </Link>
              <Link to="/search" className="px-5 py-2.5 rounded-full bg-coral text-ivory text-sm font-semibold hover:bg-coral-deep">
                + Add Song
              </Link>
            </>
          ) : (
            <>
              <Link to="/create-room" className="px-5 py-2.5 rounded-full bg-teal text-ivory text-sm font-semibold hover:bg-teal-cta">
                Create Room
              </Link>
              <Link to="/join-room" className="px-5 py-2.5 rounded-full border border-teal/30 bg-ivory-card text-teal text-sm font-semibold">
                Join Code
              </Link>
            </>
          )}
        </div>
      </div>

      {/* 4 Quick Action Tiles matching 01. HOME */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { to: '/together', label: 'Together', icon: Headphones, color: 'bg-coral-soft text-coral-deep' },
          { to: '/memories', label: 'Memories', icon: Heart, color: 'bg-sage-soft/70 text-sage-deep' },
          { to: '/dedicate', label: 'Dedicate', icon: Mail, color: 'bg-purple-soft/70 text-purple-deep' },
          { to: '/sleep', label: 'Sleep Mode', icon: Moon, color: 'bg-ochre-soft text-ochre-deep' },
        ].map(({ to, label, icon: Icon, color }) => (
          <Link
            key={to}
            to={to}
            className="tt-paper-card rounded-3xl p-4 flex flex-col items-center gap-2 hover:-translate-y-0.5 transition-transform"
          >
            <div className={`w-11 h-11 rounded-2xl flex items-center justify-center ${color}`}>
              <Icon className="w-5 h-5" />
            </div>
            <span className="text-xs font-semibold text-ink">{label}</span>
          </Link>
        ))}
      </div>

      {/* Our Playlists */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-2xl font-semibold text-ink">Our Playlists</h2>
          <Link to="/playlists" className="text-xs font-semibold text-coral-deep hover:underline">
            See All ›
          </Link>
        </div>
        {playlists.length ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
            {playlists.slice(0, 6).map((pl) => (
              <Link
                key={pl.id}
                to="/playlists"
                className={`rounded-3xl p-5 min-h-[148px] flex flex-col justify-end text-ivory shadow-soft bg-gradient-to-br ${
                  toneGradient[pl.coverTone] || toneGradient.teal
                }`}
              >
                <div className="text-[10px] uppercase tracking-widest opacity-80">{pl.occasion}</div>
                <div className="font-serif text-lg font-semibold leading-snug mt-1">{pl.name}</div>
                <div className="text-[11px] opacity-80 mt-0.5">{pl.tracks.length} songs</div>
              </Link>
            ))}
          </div>
        ) : (
          <div className="grid sm:grid-cols-3 gap-3.5">
            {[
              { name: 'Our Mix ♡', tone: 'coral', sub: 'Search & save favourites' },
              { name: 'Night Talks ☾', tone: 'teal', sub: 'Late-night slow songs' },
              { name: 'Love Letters ♡', tone: 'purple', sub: 'Songs tied to moments' },
            ].map((card) => (
              <Link
                key={card.name}
                to="/playlists"
                className={`rounded-3xl p-5 min-h-[136px] flex flex-col justify-end text-ivory shadow-soft bg-gradient-to-br ${toneGradient[card.tone]}`}
              >
                <div className="font-serif text-xl font-semibold">{card.name}</div>
                <div className="text-xs opacity-85 mt-1">{card.sub}</div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Discover / History Quick Row */}
      <div className="grid sm:grid-cols-2 gap-3.5">
        <Link to="/search" className="tt-paper-card rounded-3xl p-5 flex items-center gap-4 hover:border-teal/40 transition">
          <div className="w-12 h-12 rounded-2xl bg-teal text-ivory flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <div className="font-serif text-lg font-semibold">Discover & Upload Music</div>
            <div className="text-xs text-ink-muted">Audius full streams, YouTube embeds, previews & personal audio files.</div>
          </div>
        </Link>
        <Link to="/history" className="tt-paper-card rounded-3xl p-5 flex items-center gap-4 hover:border-teal/40 transition">
          <div className="w-12 h-12 rounded-2xl bg-purple-soft text-purple-deep flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <div className="font-serif text-lg font-semibold">Shared Listening History</div>
            <div className="text-xs text-ink-muted">Revisit every song you heard together in this room.</div>
          </div>
        </Link>
      </div>
    </div>
  );
}
