import React, { useEffect, useRef, useState } from 'react';
import WaveSurfer from 'wavesurfer.js';
import { apiFetch } from '../../services/api';

interface WaveformPlayerProps {
  trackId?: string;
  progressRatio: number; // 0..1
  onSeekRatio?: (ratio: number) => void;
  dark?: boolean;
}

/**
 * Interactive waveform powered by WaveSurfer.js using cached FFmpeg peak arrays.
 * Gracefully falls back to a sleek responsive bar visualizer when raw peaks aren't exposed
 * (e.g. official YouTube embeds or external streams).
 */
export function WaveformPlayer({ trackId, progressRatio, onSeekRatio, dark = true }: WaveformPlayerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const wsRef = useRef<WaveSurfer | null>(null);
  const [peaks, setPeaks] = useState<number[]>([]);

  useEffect(() => {
    let active = true;
    setPeaks([]);
    if (!trackId || !trackId.startsWith('upload:')) return;
    apiFetch<{ waveform?: { peaks?: number[] } }>(`/api/music/${encodeURIComponent(trackId)}/waveform`)
      .then((res) => {
        if (active && res.waveform?.peaks?.length) {
          setPeaks(res.waveform.peaks);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [trackId]);

  useEffect(() => {
    if (!containerRef.current || peaks.length === 0) return;
    wsRef.current?.destroy();
    const ws = WaveSurfer.create({
      container: containerRef.current,
      height: 44,
      waveColor: dark ? 'rgba(247, 236, 223, 0.25)' : 'rgba(17, 81, 85, 0.22)',
      progressColor: dark ? '#FAD28F' : '#115155',
      cursorColor: '#E57164',
      barWidth: 2,
      barGap: 2,
      barRadius: 2,
      peaks: [peaks],
      duration: 100,
      interact: true,
    });
    ws.on('interaction', (newTime: number) => {
      if (onSeekRatio) onSeekRatio(Math.max(0, Math.min(1, newTime / 100)));
    });
    wsRef.current = ws;
    return () => {
      ws.destroy();
      wsRef.current = null;
    };
  }, [peaks, dark, onSeekRatio]);

  useEffect(() => {
    if (wsRef.current) {
      wsRef.current.setTime(Math.max(0, Math.min(1, progressRatio)) * 100);
    }
  }, [progressRatio]);

  if (peaks.length > 0) {
    return <div ref={containerRef} className="w-full cursor-pointer" />;
  }

  // Graceful fallback interactive progress bar with gentle harmonic contour
  const bars = 42;
  return (
    <div
      className="w-full h-11 flex items-center gap-[3px] cursor-pointer"
      onClick={(e) => {
        if (!onSeekRatio) return;
        const rect = e.currentTarget.getBoundingClientRect();
        onSeekRatio(Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)));
      }}
      role="slider"
      aria-label="Waveform seek bar"
      aria-valuenow={Math.round(progressRatio * 100)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      {Array.from({ length: bars }).map((_, idx) => {
        const ratio = idx / (bars - 1);
        const active = ratio <= progressRatio;
        const h = 24 + Math.abs(Math.sin(idx * 0.55) * 48 + Math.cos(idx * 0.25) * 20);
        return (
          <div
            key={idx}
            className="flex-1 rounded-full transition-colors duration-200"
            style={{
              height: `${Math.min(100, h)}%`,
              backgroundColor: active
                ? dark ? '#FAD28F' : '#115155'
                : dark ? 'rgba(247, 236, 223, 0.22)' : 'rgba(17, 81, 85, 0.18)',
            }}
          />
        );
      })}
    </div>
  );
}
