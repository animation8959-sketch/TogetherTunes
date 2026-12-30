import React from 'react';
import { LiveLyricsPanel } from '../components/lyrics/LiveLyricsPanel';
import { useRoom } from '../context/RoomContext';
import { useSubtitles } from '../hooks/useSubtitles';

export function LyricsPage() {
  const { state, positionMs, seekTo } = useRoom();
  const track = state?.currentTrack || null;
  const sub = useSubtitles(track, positionMs);

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div>
        <h1 className="font-serif text-3xl sm:text-4xl font-semibold">Live Lyrics</h1>
        <p className="text-sm text-ink-muted mt-1">
          {track ? `${track.title} — ${track.artist}` : 'Synchronized line & word-level lyrics follow the shared playback position.'}
        </p>
      </div>

      <LiveLyricsPanel
        track={track}
        subtitles={sub.subtitles}
        activeMatch={sub.activeMatch}
        loading={sub.loading}
        activeJob={sub.activeJob}
        onSeekMs={seekTo}
        onGenerateWhisper={() => sub.generateWhisperCaptions()}
        onSaveEdits={(segs) => sub.saveEditedSubtitles(segs)}
      />
    </div>
  );
}
