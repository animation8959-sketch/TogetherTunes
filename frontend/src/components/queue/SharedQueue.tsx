import React, { useState } from 'react';
import { GripVertical, Music2, Play, Trash2 } from 'lucide-react';
import { QueueItem } from '@shared/types';
import { formatTimeMs } from '../../services/playback/SubtitleController';

interface SharedQueueProps {
  queue: QueueItem[];
  onPlayNow: (item: QueueItem) => void;
  onRemove: (queueItemId: string) => void;
  onReorder: (orderedIds: string[]) => void;
}

/**
 * Collaborative drag-and-drop music queue (matches screen 03 Up Next cards).
 * Displays who added every song and syncs reorders in real time.
 */
export function SharedQueue({ queue, onPlayNow, onRemove, onReorder }: SharedQueueProps) {
  const [dragIdx, setDragIdx] = useState<number | null>(null);

  const handleDrop = (targetIdx: number) => {
    if (dragIdx === null || dragIdx === targetIdx) return;
    const copy = [...queue];
    const [moved] = copy.splice(dragIdx, 1);
    copy.splice(targetIdx, 0, moved);
    setDragIdx(null);
    onReorder(copy.map((i) => i.queueItemId));
  };

  if (!queue.length) {
    return (
      <div className="tt-paper-card rounded-3xl p-8 text-center">
        <Music2 className="w-8 h-8 text-teal/50 mx-auto mb-2" />
        <p className="font-serif text-lg text-ink">The shared queue is quiet</p>
        <p className="text-xs text-ink-muted mt-1">Search songs or upload an audio file to add tracks together.</p>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {queue.map((item, idx) => (
        <div
          key={item.queueItemId}
          draggable
          onDragStart={() => setDragIdx(idx)}
          onDragOver={(e) => e.preventDefault()}
          onDrop={() => handleDrop(idx)}
          onDragEnd={() => setDragIdx(null)}
          className={`tt-paper-card rounded-2xl p-2.5 sm:p-3 flex items-center gap-3 transition ${
            dragIdx === idx ? 'opacity-50 scale-[0.98]' : ''
          }`}
        >
          <button
            onClick={() => onPlayNow(item)}
            className="w-12 h-12 rounded-xl overflow-hidden bg-teal-card shrink-0 relative group"
            title="Play together now"
          >
            {item.artworkUrl ? (
              <img src={item.artworkUrl} alt={item.title} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center">
                <Music2 className="w-5 h-5 text-ochre-bright" />
              </div>
            )}
            <span className="absolute inset-0 bg-teal-deep/60 opacity-0 group-hover:opacity-100 flex items-center justify-center transition">
              <Play className="w-4 h-4 text-ivory fill-current" />
            </span>
          </button>

          <div className="flex-1 min-w-0">
            <div className="text-sm font-semibold text-ink truncate">{item.title}</div>
            <div className="text-xs text-ink-muted truncate">
              {item.artist}
              {item.durationMs > 0 ? ` · ${formatTimeMs(item.durationMs)}` : ''}
            </div>
            {item.addedByName && (
              <div className="text-[10px] text-purple-deep font-medium mt-0.5">
                Added by {item.addedByName}
              </div>
            )}
          </div>

          <button
            onClick={() => onRemove(item.queueItemId)}
            aria-label={`Remove ${item.title}`}
            className="p-2 rounded-full text-ink-muted hover:text-coral-deep hover:bg-coral-soft transition"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <div className="p-1.5 text-ink-muted/60 cursor-grab active:cursor-grabbing" title="Drag to reorder">
            <GripVertical className="w-4 h-4" />
          </div>
        </div>
      ))}
    </div>
  );
}
