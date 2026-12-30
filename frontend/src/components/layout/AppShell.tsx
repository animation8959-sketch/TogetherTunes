import React from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Clock, Compass, Headphones, Heart, Home, ListMusic, Lock, Mail, Moon,
  Music2, Pause, Play, Radio, Settings, SkipForward, User, WifiOff,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useRoom } from '../../context/RoomContext';
import { ReactionOverlay } from '../player/ReactionOverlay';

const SIDEBAR_LINKS = [
  { to: '/home', label: 'Home', icon: Home },
  { to: '/together', label: 'Together', icon: Headphones },
  { to: '/player', label: 'Now Playing', icon: Music2 },
  { to: '/search', label: 'Discover', icon: Compass },
  { to: '/queue', label: 'Shared Queue', icon: ListMusic },
  { to: '/playlists', label: 'Playlists', icon: Radio },
  { to: '/lyrics', label: 'Live Lyrics', icon: Heart },
  { to: '/memories', label: 'Memories', icon: Heart },
  { to: '/dedicate', label: 'Dedicate', icon: Mail },
  { to: '/history', label: 'History', icon: Clock },
  { to: '/sleep', label: 'Sleep Mode', icon: Moon },
  { to: '/profile', label: 'Profile', icon: User },
  { to: '/settings', label: 'Settings', icon: Settings },
];

const MOBILE_NAV = [
  { to: '/home', label: 'Home', icon: Home },
  { to: '/together', label: 'Together', icon: Headphones },
  { to: '/playlists', label: 'Playlists', icon: ListMusic },
  { to: '/memories', label: 'Memories', icon: Heart },
  { to: '/profile', label: 'You', icon: User },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { room, state, connected, reconnecting, togglePlayPause, nextTrack, autoplayBlocked, unlockAutoplay } = useRoom();
  const loc = useLocation();
  const nav = useNavigate();

  const isPlayer = loc.pathname === '/player';
  const isMemories = loc.pathname === '/memories';
  const bgCls = isPlayer
    ? 'tt-now-playing-bg text-ivory'
    : isMemories
      ? 'tt-memories-bg text-ink'
      : 'bg-ivory text-ink';

  const track = state?.currentTrack;
  const isPlaying = state?.status === 'playing';
  const showMiniPlayer = Boolean(track) && !isPlayer;

  return (
    <div className={`min-h-screen flex ${bgCls} transition-colors duration-300`}>
      <ReactionOverlay />

      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex flex-col w-64 shrink-0 border-r border-ivory-line/60 bg-ivory-card/90 backdrop-blur text-ink sticky top-0 h-screen px-4 py-6 z-20">
        <button onClick={() => nav('/home')} className="text-left px-3 mb-6">
          <div className="font-serif italic text-2xl font-semibold text-teal">TogetherTunes</div>
          <div className="text-[11px] uppercase tracking-[0.16em] text-ink-muted mt-0.5">Two People · One Playlist</div>
        </button>

        {room ? (
          <div className="mx-1 mb-4 p-3 rounded-2xl bg-sage-soft/55 border border-sage/40">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-sage-deep">
              <span className={`w-2 h-2 rounded-full ${connected ? 'bg-sage-deep animate-pulse' : 'bg-coral'}`} />
              {connected ? 'Live Together' : 'Reconnecting'}
            </div>
            <div className="text-sm font-semibold text-ink truncate mt-1">{room.name}</div>
            <div className="text-[11px] text-ink-muted font-mono tracking-wider">CODE: {room.code}</div>
          </div>
        ) : (
          <div className="mx-1 mb-4 flex gap-2">
            <button onClick={() => nav('/create-room')} className="flex-1 py-2 rounded-full bg-teal text-ivory text-xs font-medium">Create</button>
            <button onClick={() => nav('/join-room')} className="flex-1 py-2 rounded-full border border-teal/30 text-teal text-xs font-medium">Join</button>
          </div>
        )}

        <nav className="flex-1 overflow-y-auto space-y-0.5 pr-1">
          {SIDEBAR_LINKS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm transition ${
                  isActive
                    ? 'bg-teal text-ivory font-medium shadow-soft'
                    : 'text-ink-muted hover:bg-ivory hover:text-teal'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        {user && (
          <div className="mt-4 pt-3 border-t border-ivory-line px-2 flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-teal text-ivory flex items-center justify-center font-serif font-semibold">
              {user.displayName.charAt(0).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-medium truncate">{user.displayName}</div>
              <div className="text-[11px] text-ink-muted truncate">{user.city || 'Listening globally'}</div>
            </div>
          </div>
        )}
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {reconnecting && (
          <div className="bg-coral-deep text-ivory text-xs font-medium px-4 py-2 flex items-center justify-center gap-2 z-40">
            <WifiOff className="w-3.5 h-3.5" />
            Connection interrupted — automatically reconnecting and restoring room playback...
          </div>
        )}

        {autoplayBlocked && (
          <button
            onClick={unlockAutoplay}
            className="bg-ochre text-ink text-xs font-semibold px-4 py-2.5 text-center z-40 shadow-soft"
          >
            Tap here to enable synchronized audio on this device
          </button>
        )}

        <main className={`flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 pt-5 ${showMiniPlayer ? 'pb-40 lg:pb-28' : 'pb-24 lg:pb-12'}`}>
          {children}
        </main>
      </div>

      {/* Persistent Mini Player Bar */}
      {showMiniPlayer && track && (
        <div className="fixed bottom-[72px] lg:bottom-5 left-3 right-3 lg:left-[276px] lg:right-6 z-30">
          <div className="max-w-4xl mx-auto rounded-2xl bg-teal-deep text-ivory px-3.5 py-2.5 flex items-center gap-3 shadow-polaroid border border-ochre/25">
            <button onClick={() => nav('/player')} className="flex items-center gap-3 flex-1 min-w-0 text-left">
              {track.artworkUrl ? (
                <img src={track.artworkUrl} alt={track.title} className="w-11 h-11 rounded-xl object-cover shrink-0 border border-ivory/15" />
              ) : (
                <div className="w-11 h-11 rounded-xl bg-teal-card flex items-center justify-center shrink-0">
                  <Music2 className="w-5 h-5 text-ochre-bright" />
                </div>
              )}
              <div className="min-w-0">
                <div className="text-sm font-medium truncate flex items-center gap-1.5">
                  {track.title}
                  {state?.controlLocked && <Lock className="w-3 h-3 text-ochre-bright shrink-0" />}
                </div>
                <div className="text-[11px] text-ivory/70 truncate">{track.artist}</div>
              </div>
            </button>
            <button
              onClick={togglePlayPause}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="w-9 h-9 rounded-full bg-ochre text-ink flex items-center justify-center shrink-0 hover:bg-ochre-bright transition"
            >
              {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
            </button>
            <button
              onClick={nextTrack}
              aria-label="Next track"
              className="w-9 h-9 rounded-full bg-teal-card text-ivory flex items-center justify-center shrink-0 hover:bg-teal transition"
            >
              <SkipForward className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Mobile Bottom Navigation (matches reference 01. HOME) */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-ivory-card/95 backdrop-blur border-t border-ivory-line px-2 py-2 flex justify-around">
        {MOBILE_NAV.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `flex flex-col items-center gap-1 px-3 py-1 rounded-xl text-[11px] transition ${
                isActive ? 'text-teal font-semibold' : 'text-ink-muted'
              }`
            }
          >
            <Icon className="w-5 h-5" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
