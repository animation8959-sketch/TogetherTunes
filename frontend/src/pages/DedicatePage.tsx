import React, { useEffect, useState } from 'react';
import { Heart, Music2, Play, Send } from 'lucide-react';
import { NormalizedTrack } from '@shared/types';
import { useAuth } from '../context/AuthContext';
import { useRoom } from '../context/RoomContext';
import { useToast } from '../context/ToastContext';
import { apiFetch } from '../services/api';

interface Dedication {
  id: string;
  senderName: string;
  recipientName: string;
  message: string;
  track: NormalizedTrack;
  createdAt: string;
}

/**
 * Reference Screen 05. DEDICATE A SONG
 * Warm Ivory background, tilted ivory letter peeking out of a Coral envelope
 * sealed with a Deep Teal wax heart emblem, linked song pill, Deep Teal CTA button.
 */
export function DedicatePage() {
  const { user } = useAuth();
  const { room, state, playTrack } = useRoom();
  const { notify } = useToast();
  const partner = state?.participants.find((p) => p.userId !== user?.id);

  const [recipientName, setRecipientName] = useState(partner?.displayName || 'My Love');
  const [message, setMessage] = useState('This song always reminds me of you...');
  const [dedications, setDedications] = useState<Dedication[]>([]);
  const [busy, setBusy] = useState(false);

  const load = () => {
    const q = room ? `?roomId=${encodeURIComponent(room.id)}` : '';
    apiFetch<{ dedications: Dedication[] }>(`/api/dedications${q}`)
      .then((res) => setDedications(res.dedications))
      .catch(() => {});
  };

  useEffect(() => {
    load();
  }, [room?.id]);

  useEffect(() => {
    if (partner?.displayName) setRecipientName(partner.displayName);
  }, [partner?.displayName]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!state?.currentTrack) {
      notify('Select or play a song first to dedicate it!', 'ochre');
      return;
    }
    setBusy(true);
    try {
      await apiFetch('/api/dedications', {
        method: 'POST',
        body: JSON.stringify({
          roomId: room?.id,
          recipientName,
          message,
          sealColor: 'teal',
          track: state.currentTrack,
        }),
      });
      notify(`Dedication sent to ${recipientName} ♡`, 'sage');
      load();
    } catch (err: any) {
      notify(err?.message || 'Could not send dedication', 'coral');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto space-y-8">
      <div className="text-center">
        <h1 className="font-serif italic text-3xl sm:text-4xl font-semibold text-ink">Dedicate a Song</h1>
        <p className="text-xs text-ink-muted mt-1">Seal a song with a personal note and send it live.</p>
      </div>

      {/* Wax-Sealed Coral Envelope Composer matching 05. DEDICATE */}
      <form onSubmit={handleSend} className="space-y-5">
        <div className="relative pt-24 pb-4 px-2">
          {/* Ivory Letter Card */}
          <div className="tt-paper-card rounded-2xl p-6 pb-20 -mt-20 rotate-[-1deg] relative z-10 mx-3">
            <div className="font-serif italic text-xl text-ink flex items-center gap-1.5">
              For
              <input
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                className="bg-transparent border-b border-ivory-line outline-none font-serif italic text-teal w-40 px-1"
                required
              />
              <span className="text-coral">♡</span>
            </div>
            <textarea
              required
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full mt-3 bg-transparent font-serif italic text-lg text-ink leading-relaxed outline-none resize-none"
              placeholder="This song always reminds me of you..."
            />
          </div>

          {/* Coral Envelope Body */}
          <div className="relative -mt-14 z-20 rounded-b-[28px] rounded-t-xl h-32 bg-gradient-to-br from-coral to-coral-deep shadow-polaroid flex items-center justify-center border-t border-ivory/20">
            <div className="w-16 h-16 rounded-full tt-wax-seal flex items-center justify-center border-2 border-ivory/20">
              <Heart className="w-7 h-7 text-ochre-bright" />
            </div>
          </div>
        </div>

        {/* Linked Song Card */}
        <div className="tt-paper-card rounded-2xl p-3.5 flex items-center gap-3">
          {state?.currentTrack?.artworkUrl ? (
            <img src={state.currentTrack.artworkUrl} alt={state.currentTrack.title} className="w-12 h-12 rounded-xl object-cover" />
          ) : (
            <div className="w-12 h-12 rounded-xl bg-purple-soft text-purple-deep flex items-center justify-center">
              <Music2 className="w-5 h-5" />
            </div>
          )}
          <div className="flex-1 min-w-0">
            <div className="font-semibold text-sm truncate">
              {state?.currentTrack?.title || 'No track selected yet'}
            </div>
            <div className="text-xs text-ink-muted truncate">
              {state?.currentTrack?.artist || 'Play a song to attach it to this envelope'}
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={busy}
          className="w-full py-4 rounded-full bg-teal-cta text-ivory font-semibold text-sm inline-flex items-center justify-center gap-2 shadow-polaroid hover:bg-teal disabled:opacity-60 transition"
        >
          <Send className="w-4 h-4" />
          {busy ? 'Sealing & sending...' : `Send to ${recipientName || 'Partner'}`}
        </button>
      </form>

      {/* Sent / Received Dedications */}
      {dedications.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-serif text-2xl font-semibold">Recent Notes</h2>
          {dedications.map((d) => (
            <div key={d.id} className="tt-paper-card rounded-2xl p-4 space-y-2">
              <div className="flex items-center justify-between text-xs text-ink-muted">
                <span><strong className="text-teal">{d.senderName}</strong> → <strong>{d.recipientName}</strong></span>
                <span>{new Date(d.createdAt).toLocaleDateString()}</span>
              </div>
              <p className="font-serif italic text-base text-ink">“{d.message}”</p>
              <button
                onClick={() => playTrack(d.track, 0)}
                className="inline-flex items-center gap-2 text-xs font-semibold text-coral-deep hover:underline"
              >
                <Play className="w-3.5 h-3.5 fill-current" /> Play “{d.track.title}”
              </button>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
