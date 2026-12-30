import React, { useEffect, useState } from 'react';
import { Heart, Music2, Play, Plus, Trash2 } from 'lucide-react';
import { NormalizedTrack } from '@shared/types';
import { useRoom } from '../context/RoomContext';
import { useToast } from '../context/ToastContext';
import { apiFetch } from '../services/api';

interface Playlist {
  id: string;
  name: string;
  description: string;
  occasion: string;
  coverTone: 'teal' | 'coral' | 'purple' | 'sage' | 'ochre';
  tracks: NormalizedTrack[];
}

const TONE_BG: Record<string, string> = {
  teal: 'from-teal via-teal-deep to-teal-header',
  coral: 'from-coral via-coral-deep to-ochre',
  purple: 'from-purple via-purple-deep to-teal-deep',
  sage: 'from-sage via-sage-deep to-teal',
  ochre: 'from-ochre via-ochre-deep to-coral-deep',
};

export function PlaylistsPage() {
  const { room, state, playTrack, addToQueue } = useRoom();
  const { notify } = useToast();
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [favourites, setFavourites] = useState<NormalizedTrack[]>([]);
  const [name, setName] = useState('');
  const [occasion, setOccasion] = useState('anniversary');
  const [coverTone, setCoverTone] = useState<Playlist['coverTone']>('teal');
  const [creating, setCreating] = useState(false);

  const load = () => {
    const q = room ? `?roomId=${encodeURIComponent(room.id)}` : '';
    apiFetch<{ playlists: Playlist[] }>(`/api/playlists${q}`)
      .then((res) => setPlaylists(res.playlists))
      .catch(() => {});
    apiFetch<{ favourites: NormalizedTrack[] }>('/api/favourites')
      .then((res) => setFavourites(res.favourites))
      .catch(() => {});
  };

  const removeFavourite = async (track: NormalizedTrack) => {
    await apiFetch('/api/favourites/toggle', { method: 'POST', body: JSON.stringify({ track }) });
    load();
  };

  useEffect(() => {
    load();
  }, [room?.id]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      await apiFetch('/api/playlists', {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim(),
          occasion,
          coverTone,
          roomId: room?.id,
          tracks: state?.currentTrack ? [state.currentTrack] : [],
        }),
      });
      setName('');
      setCreating(false);
      notify('Shared playlist created!', 'sage');
      load();
    } catch (err: any) {
      notify(err?.message || 'Could not create playlist', 'coral');
    }
  };

  const addCurrent = async (plId: string) => {
    if (!state?.currentTrack) {
      notify('Play a song first to save it into this playlist', 'ochre');
      return;
    }
    await apiFetch(`/api/playlists/${plId}/tracks`, {
      method: 'POST',
      body: JSON.stringify({ track: state.currentTrack }),
    });
    notify('Added currently playing song', 'sage');
    load();
  };

  const removePlaylist = async (plId: string) => {
    await apiFetch(`/api/playlists/${plId}`, { method: 'DELETE' });
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold">Shared Playlists</h1>
          <p className="text-sm text-ink-muted mt-1">Collections for anniversaries, birthdays, late nights, and everyday moments.</p>
        </div>
        <button
          onClick={() => setCreating((v) => !v)}
          className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-teal text-ivory text-xs font-semibold hover:bg-teal-cta"
        >
          <Plus className="w-4 h-4" /> New Playlist
        </button>
      </div>

      {creating && (
        <form onSubmit={handleCreate} className="tt-paper-card rounded-3xl p-5 grid sm:grid-cols-4 gap-3 items-end">
          <div className="sm:col-span-2">
            <label className="block text-[11px] uppercase font-semibold text-ink-muted mb-1">Playlist Name</label>
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Our Anniversary Evening"
              className="w-full px-4 py-2.5 rounded-2xl bg-ivory border border-ivory-line text-sm outline-none"
            />
          </div>
          <div>
            <label className="block text-[11px] uppercase font-semibold text-ink-muted mb-1">Occasion</label>
            <select value={occasion} onChange={(e) => setOccasion(e.target.value)} className="w-full px-3 py-2.5 rounded-2xl bg-ivory border border-ivory-line text-sm">
              <option value="anniversary">Anniversary</option>
              <option value="birthday">Birthday</option>
              <option value="night-talks">Night Talks</option>
              <option value="road-trip">Road Trip</option>
              <option value="everyday">Everyday</option>
            </select>
          </div>
          <div className="flex gap-2 items-center">
            {(['teal', 'coral', 'purple', 'sage', 'ochre'] as const).map((tone) => (
              <button
                key={tone}
                type="button"
                onClick={() => setCoverTone(tone)}
                className={`w-7 h-7 rounded-full border-2 ${coverTone === tone ? 'border-ink scale-110' : 'border-transparent'} bg-gradient-to-br ${TONE_BG[tone]}`}
              />
            ))}
            <button type="submit" className="ml-auto px-4 py-2.5 rounded-full bg-coral text-ivory text-xs font-semibold">Save</button>
          </div>
        </form>
      )}

      {playlists.length ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {playlists.map((pl) => (
            <div key={pl.id} className="tt-paper-card rounded-3xl overflow-hidden flex flex-col">
              <div className={`p-5 text-ivory bg-gradient-to-br ${TONE_BG[pl.coverTone] || TONE_BG.teal}`}>
                <div className="flex items-start justify-between">
                  <span className="text-[10px] uppercase tracking-widest opacity-80">{pl.occasion}</span>
                  <button onClick={() => removePlaylist(pl.id)} className="opacity-70 hover:opacity-100" title="Delete playlist">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <h3 className="font-serif text-2xl font-semibold mt-2">{pl.name}</h3>
                <p className="text-xs opacity-80 mt-0.5">{pl.tracks.length} songs</p>
              </div>
              <div className="p-4 flex-1 space-y-2">
                {pl.tracks.slice(0, 3).map((t) => (
                  <button
                    key={t.id}
                    onClick={() => playTrack(t, 0)}
                    className="w-full flex items-center gap-2.5 p-2 rounded-xl hover:bg-ivory transition text-left"
                  >
                    <div className="w-8 h-8 rounded-lg bg-teal-soft bg-teal/10 flex items-center justify-center shrink-0">
                      <Play className="w-3.5 h-3.5 text-teal fill-current" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{t.title}</div>
                      <div className="text-[11px] text-ink-muted truncate">{t.artist}</div>
                    </div>
                  </button>
                ))}
                {!pl.tracks.length && (
                  <div className="text-xs text-ink-muted flex items-center gap-2 py-2">
                    <Music2 className="w-4 h-4" /> No tracks saved yet
                  </div>
                )}
                <button
                  onClick={() => addCurrent(pl.id)}
                  className="w-full mt-2 py-2 rounded-full border border-teal/25 text-teal text-xs font-semibold hover:bg-teal hover:text-ivory transition"
                >
                  + Add Current Song
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="tt-paper-card rounded-3xl p-10 text-center space-y-2">
          <Music2 className="w-8 h-8 text-teal/50 mx-auto" />
          <p className="font-serif text-xl">Create your first shared playlist</p>
          <p className="text-xs text-ink-muted">Save special songs for anniversaries, birthdays, and quiet nights.</p>
        </div>
      )}

      {/* Saved Favourites */}
      <section className="space-y-3 pt-2">
        <div className="flex items-center gap-2">
          <Heart className="w-5 h-5 text-coral fill-current" />
          <h2 className="font-serif text-2xl font-semibold">Saved Favourites ({favourites.length})</h2>
        </div>
        {favourites.length ? (
          <div className="grid sm:grid-cols-2 gap-3">
            {favourites.map((track) => (
              <div key={track.id} className="tt-paper-card rounded-2xl p-3 flex items-center gap-3">
                {track.artworkUrl ? (
                  <img src={track.artworkUrl} alt={track.title} className="w-12 h-12 rounded-xl object-cover shrink-0" />
                ) : (
                  <div className="w-12 h-12 rounded-xl bg-coral-soft text-coral-deep flex items-center justify-center shrink-0">
                    <Music2 className="w-5 h-5" />
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-semibold truncate">{track.title}</div>
                  <div className="text-xs text-ink-muted truncate">{track.artist}</div>
                </div>
                <button onClick={() => playTrack(track, 0)} className="p-2 rounded-full bg-teal text-ivory" title="Play">
                  <Play className="w-3.5 h-3.5 fill-current" />
                </button>
                <button onClick={() => addToQueue(track)} className="p-2 rounded-full bg-coral-soft text-coral-deep" title="Add to queue">
                  <Plus className="w-3.5 h-3.5" />
                </button>
                <button onClick={() => removeFavourite(track)} className="p-2 rounded-full text-ink-muted hover:text-coral-deep" title="Remove favourite">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="tt-paper-card rounded-2xl p-6 text-center text-xs text-ink-muted">
            Tap the heart on Now Playing to save favourite songs here.
          </div>
        )}
      </section>
    </div>
  );
}
