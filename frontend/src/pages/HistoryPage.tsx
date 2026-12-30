import React from 'react';
import { Clock, Music2, Play, Plus } from 'lucide-react';
import { useRoom } from '../context/RoomContext';

export function HistoryPage() {
  const { state, playTrack, addToQueue } = useRoom();
  const history = state?.history || [];

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="font-serif text-3xl sm:text-4xl font-semibold">Listening History</h1>
        <p className="text-sm text-ink-muted mt-1">Revisit every song you listened to together in this room.</p>
      </div>

      {history.length ? (
        <div className="space-y-2.5">
          {history.map((track, i) => (
            <div key={`${track.id}-${i}`} className="tt-paper-card rounded-2xl p-3 flex items-center gap-3">
              {track.artworkUrl ? (
                <img src={track.artworkUrl} alt={track.title} className="w-12 h-12 rounded-xl object-cover" />
              ) : (
                <div className="w-12 h-12 rounded-xl bg-teal text-ochre-bright flex items-center justify-center">
                  <Music2 className="w-5 h-5" />
                </div>
              )}
              <div className="flex-1 min-w-0">
                <div className="text-sm font-semibold truncate">{track.title}</div>
                <div className="text-xs text-ink-muted truncate">
                  {track.artist}
                  {track.addedByName ? ` · Selected by ${track.addedByName}` : ''}
                </div>
              </div>
              <button onClick={() => playTrack(track, 0)} className="p-2 rounded-full bg-teal text-ivory" title="Play again">
                <Play className="w-3.5 h-3.5 fill-current" />
              </button>
              <button onClick={() => addToQueue(track)} className="p-2 rounded-full bg-coral-soft text-coral-deep" title="Add to queue">
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="tt-paper-card rounded-3xl p-10 text-center space-y-2">
          <Clock className="w-8 h-8 text-teal/50 mx-auto" />
          <p className="font-serif text-xl">No shared history yet</p>
          <p className="text-xs text-ink-muted">Songs you play in your listening room will appear here automatically.</p>
        </div>
      )}
    </div>
  );
}
