import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Calendar, ChevronLeft, ChevronRight, Music2, Play, Plus, Trash2 } from 'lucide-react';
import { NormalizedTrack } from '@shared/types';
import { useRoom } from '../context/RoomContext';
import { useToast } from '../context/ToastContext';
import { apiFetch } from '../services/api';

interface Memory {
  id: string;
  title: string;
  note: string;
  memoryDate: string;
  occasion: string;
  photoUrl?: string;
  track?: NormalizedTrack;
  createdByName: string;
}

/**
 * Reference Screen 04. MEMORIES (JOURNAL)
 * Soft Dusty Purple canvas (#CEC2D3 -> #E3D8D8), tilted Polaroid card with date,
 * linked song pill, italic caption, and pagination ("3 / 12").
 */
export function MemoriesPage() {
  const { room, state, playTrack } = useRoom();
  const { notify } = useToast();
  const [memories, setMemories] = useState<Memory[]>([]);
  const [idx, setIdx] = useState(0);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [memoryDate, setMemoryDate] = useState(new Date().toISOString().slice(0, 10));
  const [photoUrl, setPhotoUrl] = useState('');

  const load = () => {
    const q = room ? `?roomId=${encodeURIComponent(room.id)}` : '';
    apiFetch<{ memories: Memory[] }>(`/api/memories${q}`)
      .then((res) => {
        setMemories(res.memories);
        setIdx(0);
      })
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, [room?.id]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/memories', {
        method: 'POST',
        body: JSON.stringify({
          title,
          note,
          memoryDate,
          photoUrl: photoUrl || undefined,
          roomId: room?.id,
          track: state?.currentTrack || undefined,
        }),
      });
      setTitle('');
      setNote('');
      setPhotoUrl('');
      setAdding(false);
      notify('Memory saved to your journal ♡', 'sage');
      load();
    } catch (err: any) {
      notify(err?.message || 'Could not save memory', 'coral');
    }
  };

  const handleDelete = async (id: string) => {
    await apiFetch(`/api/memories/${id}`, { method: 'DELETE' });
    load();
  };

  const current = memories[idx];

  return (
    <div className="max-w-lg mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="w-9" />
        <div className="text-center">
          <h1 className="font-serif italic text-3xl font-semibold text-ink">
            Our Memories <span className="text-coral">♡</span>
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">Songs for our special moments</p>
        </div>
        <button
          onClick={() => setAdding((v) => !v)}
          className="p-2.5 rounded-full bg-ivory-card border border-ivory-line text-teal shadow-soft hover:bg-teal hover:text-ivory transition"
          title="Add a memory"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>

      {adding && (
        <form onSubmit={handleSave} className="tt-paper-card rounded-3xl p-5 space-y-3">
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Title (e.g. Our First Date)"
            className="w-full px-4 py-2.5 rounded-2xl bg-ivory border border-ivory-line text-sm outline-none"
          />
          <textarea
            required
            value={note}
            onChange={(e) => setNote(e.target.value)}
            rows={2}
            placeholder="Write a personal note about this moment..."
            className="w-full px-4 py-2.5 rounded-2xl bg-ivory border border-ivory-line text-sm outline-none"
          />
          <div className="grid grid-cols-2 gap-2.5">
            <input
              type="date"
              required
              value={memoryDate}
              onChange={(e) => setMemoryDate(e.target.value)}
              className="px-3 py-2 rounded-2xl bg-ivory border border-ivory-line text-xs outline-none"
            />
            <input
              value={photoUrl}
              onChange={(e) => setPhotoUrl(e.target.value)}
              placeholder="Photo URL (optional)"
              className="px-3 py-2 rounded-2xl bg-ivory border border-ivory-line text-xs outline-none"
            />
          </div>
          {state?.currentTrack && (
            <div className="text-[11px] text-purple-deep bg-purple-soft/50 rounded-xl px-3 py-2">
              Will link currently playing song: <strong>{state.currentTrack.title}</strong>
            </div>
          )}
          <button type="submit" className="w-full py-2.5 rounded-full bg-teal text-ivory text-sm font-semibold">
            Save Polaroid Memory
          </button>
        </form>
      )}

      {current ? (
        <div className="space-y-5">
          {/* Polaroid Card matching 04. MEMORIES */}
          <div className="relative py-3 flex justify-center">
            <div className="absolute w-72 h-80 bg-ivory-card/60 rounded-lg -rotate-6 border border-ivory-line/60 shadow-soft" />
            <motion.div
              key={current.id}
              initial={{ opacity: 0, y: 14, rotate: -2 }}
              animate={{ opacity: 1, y: 0, rotate: 1 }}
              transition={{ duration: 0.35, ease: 'easeOut' }}
              className="tt-polaroid w-72 sm:w-80 relative hover:rotate-0 transition-transform"
            >
              <div className="aspect-square rounded overflow-hidden bg-gradient-to-br from-teal via-purple/70 to-coral/70 flex items-center justify-center">
                {current.photoUrl || current.track?.artworkUrl ? (
                  <img
                    src={current.photoUrl || current.track?.artworkUrl}
                    alt={current.title}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Music2 className="w-16 h-16 text-ivory/80" />
                )}
              </div>
              <div className="text-center mt-4 space-y-1">
                <div className="font-serif italic text-2xl font-semibold text-ink">
                  {current.title} <span className="text-coral">♡</span>
                </div>
                <div className="text-[11px] uppercase tracking-[0.18em] text-ink-muted flex items-center justify-center gap-1">
                  <Calendar className="w-3 h-3" /> {current.memoryDate}
                </div>
              </div>
              <button
                onClick={() => handleDelete(current.id)}
                className="absolute top-2 right-2 p-1.5 rounded-full bg-ivory-card/85 text-ink-muted hover:text-coral-deep"
                title="Delete memory"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          </div>

          {/* Linked Song Pill */}
          {current.track && (
            <button
              onClick={() => playTrack(current.track!, 0)}
              className="w-full tt-paper-card rounded-2xl p-3 flex items-center gap-3 text-left hover:border-teal/40 transition"
            >
              {current.track.artworkUrl ? (
                <img src={current.track.artworkUrl} alt={current.track.title} className="w-12 h-12 rounded-xl object-cover" />
              ) : (
                <div className="w-12 h-12 rounded-xl bg-teal text-ochre-bright flex items-center justify-center">
                  <Music2 className="w-5 h-5" />
                </div>
              )}
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-sm truncate">{current.track.title}</div>
                <div className="text-xs text-ink-muted truncate">{current.track.artist}</div>
              </div>
              <div className="w-9 h-9 rounded-full border border-teal/30 flex items-center justify-center text-teal">
                <Play className="w-4 h-4 fill-current ml-0.5" />
              </div>
            </button>
          )}

          {/* Caption */}
          <p className="text-center font-serif italic text-lg text-ink px-4">
            “{current.note}”
          </p>

          {/* Pagination */}
          <div className="flex items-center justify-center gap-8 pt-2">
            <button
              onClick={() => setIdx((i) => Math.max(0, i - 1))}
              disabled={idx === 0}
              className="p-2 rounded-full tt-paper-card disabled:opacity-40"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <span className="font-mono text-sm font-medium text-ink">{idx + 1} / {memories.length}</span>
            <button
              onClick={() => setIdx((i) => Math.min(memories.length - 1, i + 1))}
              disabled={idx >= memories.length - 1}
              className="p-2 rounded-full tt-paper-card disabled:opacity-40"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>
        </div>
      ) : (
        <div className="tt-paper-card rounded-3xl p-10 text-center space-y-2">
          <Calendar className="w-8 h-8 text-purple-deep mx-auto" />
          <p className="font-serif text-xl">Your memory journal is waiting</p>
          <p className="text-xs text-ink-muted">Tap the + button above to save your first song-linked polaroid memory.</p>
        </div>
      )}
    </div>
  );
}
