import React, { useEffect, useState } from 'react';
import { Music2, Play, Plus, Search, Upload } from 'lucide-react';
import { NormalizedTrack, ProcessingJob, ProviderType } from '@shared/types';
import { useRoom } from '../context/RoomContext';
import { useToast } from '../context/ToastContext';
import { apiFetch } from '../services/api';
import { formatTimeMs } from '../services/playback/SubtitleController';

const BADGE_MAP: Record<ProviderType, { label: string; cls: string }> = {
  audius: { label: 'Full Stream · Audius', cls: 'bg-sage-soft text-sage-deep' },
  itunes: { label: '30s Preview · iTunes', cls: 'bg-ochre-soft text-ochre-deep' },
  deezer: { label: '30s Preview · Deezer', cls: 'bg-purple-soft text-purple-deep' },
  youtube: { label: 'Official YouTube Embed', cls: 'bg-coral-soft text-coral-deep' },
  upload: { label: 'Your Upload', cls: 'bg-teal text-ivory' },
};

export function SearchPage() {
  const { room, playTrack, addToQueue } = useRoom();
  const { notify } = useToast();
  const [query, setQuery] = useState('');
  const [provider, setProvider] = useState<ProviderType | 'all'>('all');
  const [genre, setGenre] = useState('');
  const [results, setResults] = useState<NormalizedTrack[]>([]);
  const [uploads, setUploads] = useState<NormalizedTrack[]>([]);
  const [searching, setSearching] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [activeJob, setActiveJob] = useState<ProcessingJob | null>(null);

  const loadUploads = () => {
    apiFetch<{ tracks: NormalizedTrack[] }>('/api/music/uploads')
      .then((res) => setUploads(res.tracks))
      .catch(() => {});
  };

  useEffect(() => {
    loadUploads();
  }, []);

  useEffect(() => {
    if (!activeJob || activeJob.status === 'completed' || activeJob.status === 'failed') return;
    const t = setInterval(async () => {
      try {
        const res = await apiFetch<{ job: ProcessingJob }>(`/api/jobs/${activeJob.id}`);
        setActiveJob(res.job);
        if (res.job.status === 'completed') {
          notify('FFmpeg audio normalization & waveform complete!', 'sage');
          loadUploads();
        }
      } catch {
        clearInterval(t);
      }
    }, 1500);
    return () => clearInterval(t);
  }, [activeJob, notify]);

  const runSearch = async (qText: string) => {
    const trimmed = qText.trim();
    if (!trimmed) return;
    setSearching(true);
    try {
      const p = new URLSearchParams({ q: trimmed, provider });
      if (genre.trim()) p.set('genre', genre.trim());
      const res = await apiFetch<{ tracks: NormalizedTrack[] }>(`/api/music/search?${p.toString()}`);
      setResults(res.tracks);
      if (!res.tracks.length) notify('No authorized tracks matched your search.', 'ochre');
    } catch (err: any) {
      notify(err?.message || 'Search failed', 'coral');
    } finally {
      setSearching(false);
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    await runSearch(query);
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('audio', file);
      if (room?.id) fd.append('roomId', room.id);
      const res = await apiFetch<{ track: NormalizedTrack; duplicate: boolean; jobs: ProcessingJob[] }>('/api/music/upload', {
        method: 'POST',
        body: fd,
      });
      notify(res.duplicate ? 'Already in your library (deduplicated via SHA-256)' : `Uploaded "${res.track.title}" — ready to play immediately!`, 'sage');
      if (res.jobs?.[0]) setActiveJob(res.jobs[0]);
      loadUploads();
    } catch (err: any) {
      notify(err?.message || 'Upload failed', 'coral');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold text-ink">Discover Music</h1>
          <p className="text-sm text-ink-muted mt-1">Search authorized providers or upload your own MP3, WAV, FLAC, AAC, or OGG files.</p>
        </div>

        <label className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-coral text-ivory text-xs font-semibold cursor-pointer hover:bg-coral-deep transition shadow-soft">
          <Upload className="w-4 h-4" />
          {uploading ? 'Uploading...' : 'Upload Audio'}
          <input type="file" accept=".mp3,.wav,.flac,.aac,.m4a,.ogg,.opus" onChange={handleUpload} className="hidden" />
        </label>
      </div>

      {/* Processing Job Status Banner */}
      {activeJob && (
        <div className="tt-paper-card rounded-2xl p-4 border-ochre/40 text-xs space-y-1.5">
          <div className="flex justify-between font-semibold">
            <span>FFmpeg Pipeline: {activeJob.message}</span>
            <span>{activeJob.status.toUpperCase()} · {activeJob.progress}%</span>
          </div>
          <div className="h-1.5 rounded-full bg-ivory-line overflow-hidden">
            <div className={`h-full transition-all ${activeJob.status === 'failed' ? 'bg-coral-deep' : 'bg-teal'}`} style={{ width: `${activeJob.progress}%` }} />
          </div>
        </div>
      )}

      {/* Search Form */}
      <form onSubmit={handleSearch} className="tt-paper-card rounded-3xl p-4 grid sm:grid-cols-[1fr_auto_auto_auto] gap-3">
        <div className="flex items-center gap-2 px-3 rounded-2xl bg-ivory border border-ivory-line">
          <Search className="w-4 h-4 text-ink-muted shrink-0" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Song, artist, album, mood, or language..."
            className="w-full py-2.5 bg-transparent text-sm outline-none"
          />
        </div>
        <select
          value={provider}
          onChange={(e) => setProvider(e.target.value as any)}
          className="px-4 py-2.5 rounded-2xl bg-ivory border border-ivory-line text-sm outline-none"
        >
          <option value="all">All Authorized Sources</option>
          <option value="audius">Audius (Full Streams)</option>
          <option value="youtube">YouTube (Official Embed)</option>
          <option value="itunes">iTunes (30s Previews)</option>
          <option value="deezer">Deezer (30s Previews)</option>
          <option value="upload">Your Uploads</option>
        </select>
        <input
          value={genre}
          onChange={(e) => setGenre(e.target.value)}
          placeholder="Genre (optional)"
          className="px-4 py-2.5 rounded-2xl bg-ivory border border-ivory-line text-sm outline-none sm:w-36"
        />
        <button
          type="submit"
          disabled={searching}
          className="px-6 py-2.5 rounded-full bg-teal text-ivory text-sm font-semibold hover:bg-teal-cta disabled:opacity-60"
        >
          {searching ? 'Searching...' : 'Search'}
        </button>
      </form>

      {/* Quick Discovery Mood Chips (queries live authorized providers) */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[11px] uppercase tracking-wider text-ink-muted font-semibold mr-1">Explore:</span>
        {['Lo-fi', 'Acoustic', 'Late Night', 'Piano', 'Indie', 'Jazz', 'Ambient'].map((mood) => (
          <button
            key={mood}
            type="button"
            onClick={() => {
              setQuery(mood);
              runSearch(mood);
            }}
            className="px-3.5 py-1.5 rounded-full bg-ivory-card border border-ivory-line text-xs font-medium text-teal hover:bg-teal hover:text-ivory transition"
          >
            {mood}
          </button>
        ))}
      </div>

      {/* Search Results */}
      {results.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-serif text-2xl font-semibold">Results ({results.length})</h2>
          <div className="grid sm:grid-cols-2 gap-3">
            {results.map((track) => {
              const badge = BADGE_MAP[track.provider];
              return (
                <div key={track.id} className="tt-paper-card rounded-2xl p-3 flex items-center gap-3">
                  {track.artworkUrl ? (
                    <img src={track.artworkUrl} alt={track.title} className="w-14 h-14 rounded-xl object-cover shrink-0" />
                  ) : (
                    <div className="w-14 h-14 rounded-xl bg-teal text-ochre-bright flex items-center justify-center shrink-0">
                      <Music2 className="w-6 h-6" />
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold truncate">{track.title}</div>
                    <div className="text-xs text-ink-muted truncate">
                      {track.artist}{track.durationMs > 0 ? ` · ${formatTimeMs(track.durationMs)}` : ''}
                    </div>
                    <span className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${badge.cls}`}>
                      {badge.label}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1.5 shrink-0">
                    <button
                      onClick={() => playTrack(track, 0)}
                      className="p-2 rounded-full bg-teal text-ivory hover:bg-teal-cta"
                      title="Play together now"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                    </button>
                    <button
                      onClick={() => addToQueue(track)}
                      className="p-2 rounded-full bg-coral-soft text-coral-deep hover:bg-coral hover:text-ivory"
                      title="Add to shared queue"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* User Uploads */}
      <section className="space-y-3">
        <h2 className="font-serif text-2xl font-semibold">Your Uploaded Library ({uploads.length})</h2>
        {uploads.length ? (
          <div className="grid sm:grid-cols-2 gap-3">
            {uploads.map((t) => (
              <div key={t.id} className="tt-paper-card rounded-2xl p-3 flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-teal text-ochre-bright flex items-center justify-center shrink-0">
                  <Music2 className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-semibold truncate">{t.title}</div>
                  <div className="text-xs text-ink-muted truncate">
                    {t.artist}
                    {t.hasWaveform ? ' · Waveform ready' : ''}
                    {t.loudnessLufs ? ` · ${t.loudnessLufs} LUFS` : ''}
                  </div>
                </div>
                <button onClick={() => playTrack(t, 0)} className="p-2 rounded-full bg-teal text-ivory" title="Play">
                  <Play className="w-3.5 h-3.5 fill-current" />
                </button>
                <button onClick={() => addToQueue(t)} className="p-2 rounded-full bg-coral-soft text-coral-deep" title="Queue">
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="tt-paper-card rounded-2xl p-6 text-center text-sm text-ink-muted">
            No personal audio files uploaded yet. Uploads are processed privately with FFmpeg and support HTTP range seeking + optional Faster-Whisper captions.
          </div>
        )}
      </section>
    </div>
  );
}
