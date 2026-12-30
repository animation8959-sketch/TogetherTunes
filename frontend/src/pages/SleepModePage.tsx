import React, { useEffect, useState } from 'react';
import { Moon, X } from 'lucide-react';
import { useRoom } from '../context/RoomContext';
import { useToast } from '../context/ToastContext';

const PRESETS = [15, 30, 45, 60];

export function SleepModePage() {
  const { state, setSleepTimer } = useRoom();
  const { notify } = useToast();
  const [customMins, setCustomMins] = useState(20);
  const [remainingText, setRemainingText] = useState('');

  useEffect(() => {
    const update = () => {
      const end = state?.sleepTimerEndsAtMs;
      if (!end) {
        setRemainingText('');
        return;
      }
      const diff = Math.max(0, end - Date.now());
      const m = Math.floor(diff / 60_000);
      const s = Math.floor((diff % 60_000) / 1000);
      setRemainingText(`${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`);
    };
    update();
    const id = setInterval(update, 1000);
    return () => clearInterval(id);
  }, [state?.sleepTimerEndsAtMs]);

  const startTimer = (mins: number) => {
    setSleepTimer(mins);
    notify(`Shared sleep timer set for ${mins} minutes`, 'sage');
  };

  return (
    <div className="max-w-lg mx-auto space-y-6 text-center">
      <div className="w-16 h-16 rounded-full bg-teal text-ochre-bright mx-auto flex items-center justify-center shadow-polaroid">
        <Moon className="w-8 h-8" />
      </div>
      <div>
        <h1 className="font-serif text-3xl sm:text-4xl font-semibold">Sleep Together Mode</h1>
        <p className="text-sm text-ink-muted mt-1">
          Gently fades volume locally during the final minute and pauses playback on both devices together.
        </p>
      </div>

      {state?.sleepTimerEndsAtMs ? (
        <div className="tt-now-playing-bg text-ivory rounded-[28px] p-8 space-y-4 shadow-polaroid">
          <div className="text-xs uppercase tracking-[0.2em] text-ivory/70">Shared Timer Active</div>
          <div className="font-mono text-5xl font-semibold text-ochre-bright">{remainingText || '00:00'}</div>
          <div className="text-xs text-ivory/75">
            Set by {state.sleepTimerSetBy || 'partner'} · Either partner can cancel
          </div>
          <button
            onClick={() => setSleepTimer(null)}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-coral text-ivory text-xs font-semibold hover:bg-coral-deep"
          >
            <X className="w-4 h-4" /> Cancel Sleep Timer
          </button>
        </div>
      ) : null}

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {PRESETS.map((m) => (
          <button
            key={m}
            onClick={() => startTimer(m)}
            className="tt-paper-card rounded-3xl py-6 hover:border-teal transition"
          >
            <div className="font-serif text-3xl font-semibold text-teal">{m}</div>
            <div className="text-xs text-ink-muted mt-0.5">minutes</div>
          </button>
        ))}
      </div>

      <div className="tt-paper-card rounded-3xl p-5 flex items-center gap-3">
        <input
          type="number"
          min={1}
          max={240}
          value={customMins}
          onChange={(e) => setCustomMins(Number(e.target.value))}
          className="w-24 px-3 py-2.5 rounded-2xl bg-ivory border border-ivory-line text-center font-mono text-sm outline-none"
        />
        <span className="text-sm text-ink-muted flex-1 text-left">custom minutes</span>
        <button
          onClick={() => startTimer(Math.max(1, Math.min(240, customMins)))}
          className="px-5 py-2.5 rounded-full bg-teal text-ivory text-xs font-semibold"
        >
          Start
        </button>
      </div>
    </div>
  );
}
