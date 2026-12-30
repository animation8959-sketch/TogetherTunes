import React from 'react';
import { Link } from 'react-router-dom';
import { Plus, Repeat, Repeat1, Shuffle } from 'lucide-react';
import { SharedQueue } from '../components/queue/SharedQueue';
import { useRoom } from '../context/RoomContext';

export function QueuePage() {
  const { state, playTrack, removeFromQueue, reorderQueue, setRepeatMode, toggleShuffle } = useRoom();

  const cycleRepeat = () => {
    const next = state?.repeatMode === 'off' ? 'all' : state?.repeatMode === 'all' ? 'one' : 'off';
    setRepeatMode(next);
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold">Shared Queue</h1>
          <p className="text-sm text-ink-muted mt-1">Drag tracks to rearrange — changes sync immediately for both of you.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={toggleShuffle}
            className={`p-2.5 rounded-full border ${state?.shuffle ? 'bg-teal text-ivory border-teal' : 'tt-paper-card text-ink-muted'}`}
            title="Shuffle"
          >
            <Shuffle className="w-4 h-4" />
          </button>
          <button
            onClick={cycleRepeat}
            className={`p-2.5 rounded-full border ${state?.repeatMode !== 'off' ? 'bg-teal text-ivory border-teal' : 'tt-paper-card text-ink-muted'}`}
            title={`Repeat: ${state?.repeatMode || 'off'}`}
          >
            {state?.repeatMode === 'one' ? <Repeat1 className="w-4 h-4" /> : <Repeat className="w-4 h-4" />}
          </button>
          <Link to="/search" className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-coral text-ivory text-xs font-semibold">
            <Plus className="w-3.5 h-3.5" /> Add
          </Link>
        </div>
      </div>

      <SharedQueue
        queue={state?.queue || []}
        onPlayNow={(item) => playTrack(item, 0)}
        onRemove={removeFromQueue}
        onReorder={reorderQueue}
      />
    </div>
  );
}
