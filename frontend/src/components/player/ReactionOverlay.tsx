import React from 'react';
import { ReactionType } from '@shared/types';
import { useRoom } from '../../context/RoomContext';

const EMOJI_MAP: Record<ReactionType, string> = {
  love: '❤️',
  emotional: '🥹',
  amazing: '🔥',
  beautiful: '😍',
  funny: '😂',
  favourite: '🎵',
};

export const REACTION_LIST: Array<{ type: ReactionType; emoji: string; label: string }> = [
  { type: 'love', emoji: '❤️', label: 'Love' },
  { type: 'emotional', emoji: '🥹', label: 'Emotional' },
  { type: 'amazing', emoji: '🔥', label: 'Amazing' },
  { type: 'beautiful', emoji: '😍', label: 'Beautiful' },
  { type: 'funny', emoji: '😂', label: 'Funny' },
  { type: 'favourite', emoji: '🎵', label: 'Favourite' },
];

export function ReactionOverlay() {
  const { reactions } = useRoom();
  if (!reactions.length) return null;

  return (
    <div className="fixed inset-0 pointer-events-none z-50 overflow-hidden">
      {reactions.map((r) => (
        <div
          key={r.id}
          className="absolute bottom-28 animate-reaction-float flex flex-col items-center"
          style={{ left: `${r.xPercent}%` }}
        >
          <span className="text-3xl drop-shadow">{EMOJI_MAP[r.reaction]}</span>
          <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-teal-deep/85 text-ivory mt-1">
            {r.displayName}
          </span>
        </div>
      ))}
    </div>
  );
}

export function ReactionBar({ dark = false }: { dark?: boolean }) {
  const { sendReaction } = useRoom();
  return (
    <div
      className={`inline-flex items-center gap-1 sm:gap-2 px-3 py-2 rounded-full border ${
        dark
          ? 'bg-teal-cta/85 border-ivory/15'
          : 'bg-ivory-card border-ivory-line shadow-soft'
      }`}
    >
      {REACTION_LIST.map((r) => (
        <button
          key={r.type}
          onClick={() => sendReaction(r.type)}
          title={r.label}
          className="w-9 h-9 rounded-full flex items-center justify-center text-lg hover:scale-125 active:scale-95 transition-transform"
        >
          {r.emoji}
        </button>
      ))}
    </div>
  );
}
