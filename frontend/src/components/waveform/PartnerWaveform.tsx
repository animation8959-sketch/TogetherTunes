import React, { useEffect, useRef, useState } from 'react';
import { PartnerPresence } from '@shared/types';

function formatLocalClock(timeZone?: string): string {
  try {
    return new Intl.DateTimeFormat([], {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: timeZone || undefined,
    }).format(new Date());
  } catch {
    return '';
  }
}

interface PartnerWaveformProps {
  meName: string;
  partner?: PartnerPresence;
  isPlaying: boolean;
  getFrequencyData: () => Uint8Array | null;
}

/**
 * Signature screen 03 (Together) visual centerpiece:
 * Two circular partner avatars connected by a live Coral waveform bridge.
 */
export function PartnerWaveform({ meName, partner, isPlaying, getFrequencyData }: PartnerWaveformProps) {
  const barsRef = useRef<Array<HTMLDivElement | null>>([]);
  const barCount = 13;
  const [, setTick] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 30_000);
    return () => clearInterval(id);
  }, []);

  const myClock = formatLocalClock();
  const partnerClock = partner?.timezone ? formatLocalClock(partner.timezone) : '';

  useEffect(() => {
    let raf = 0;
    let tick = 0;
    const draw = () => {
      tick += 0.08;
      const freq = getFrequencyData();
      for (let i = 0; i < barCount; i++) {
        const el = barsRef.current[i];
        if (!el) continue;
        let energy = 0.14;
        if (isPlaying) {
          if (freq && freq.length > i * 2) {
            energy = Math.max(0.18, freq[i * 2] / 255);
          } else {
            // Smooth fallback motion when playing official embeds (no raw PCM exposed)
            const center = 1 - Math.abs(i - (barCount - 1) / 2) / ((barCount - 1) / 2);
            energy = 0.2 + center * (0.35 + 0.45 * Math.abs(Math.sin(tick * 2.1 + i * 0.7)));
          }
        }
        el.style.height = `${Math.round(8 + energy * 42)}px`;
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, getFrequencyData]);

  const partnerInitial = partner?.displayName?.charAt(0).toUpperCase() || '?';
  const partnerOnline = Boolean(partner?.online);

  return (
    <div className="flex items-center justify-center gap-4 sm:gap-7 py-4">
      {/* You */}
      <div className="flex flex-col items-center gap-2">
        <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-teal text-ivory flex items-center justify-center text-3xl font-serif shadow-polaroid border-4 border-ivory-card relative">
          {meName.charAt(0).toUpperCase()}
          <span className="w-4 h-4 rounded-full bg-sage-deep border-2 border-ivory-card absolute bottom-1 right-1" />
        </div>
        <span className="text-xs font-medium text-ink">{meName}</span>
        {myClock && <span className="text-[10px] font-mono text-ink-muted -mt-1">{myClock} local</span>}
      </div>

      {/* Live Coral Waveform Bridge */}
      <div className="flex items-center gap-1 h-14 px-1" aria-label="Live couple audio waveform">
        {Array.from({ length: barCount }).map((_, idx) => (
          <div
            key={idx}
            ref={(el) => { barsRef.current[idx] = el; }}
            className="w-1 rounded-full bg-coral transition-[height] duration-75"
            style={{ height: '14px' }}
          />
        ))}
      </div>

      {/* Partner */}
      <div className="flex flex-col items-center gap-2">
        <div className={`w-24 h-24 sm:w-28 sm:h-28 rounded-full flex items-center justify-center text-3xl font-serif shadow-polaroid border-4 border-ivory-card relative ${
          partner ? 'bg-coral text-ivory' : 'bg-ivory-line text-ink-muted'
        }`}>
          {partnerInitial}
          <span className={`w-4 h-4 rounded-full border-2 border-ivory-card absolute bottom-1 right-1 ${
            partnerOnline ? 'bg-sage-deep' : 'bg-ink-muted/50'
          }`} />
        </div>
        <span className="text-xs font-medium text-ink">
          {partner ? `${partner.displayName}${partnerOnline ? '' : ' (offline)'}` : 'Waiting for partner'}
        </span>
        {partnerClock && <span className="text-[10px] font-mono text-ink-muted -mt-1">{partnerClock} local</span>}
      </div>
    </div>
  );
}
