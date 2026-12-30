import React from 'react';
import { Music2 } from 'lucide-react';

interface CircularProgressRingProps {
  artworkUrl?: string;
  title?: string;
  progress: number; // 0..1
  isPlaying: boolean;
  onSeekRatio?: (ratio: number) => void;
}

/**
 * Signature screen 02 (Now Playing) centerpiece:
 * Circular album artwork framed by an Ochre curved progress arc.
 */
export function CircularProgressRing({
  artworkUrl,
  title,
  progress,
  isPlaying,
  onSeekRatio,
}: CircularProgressRingProps) {
  const size = 276;
  const stroke = 4;
  const radius = (size - stroke * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(1, progress));
  const dashOffset = circumference * (1 - clamped);
  const angleRad = clamped * 2 * Math.PI - Math.PI / 2;
  const knobX = size / 2 + radius * Math.cos(angleRad);
  const knobY = size / 2 + radius * Math.sin(angleRad);

  const handleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!onSeekRatio) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const theta = Math.atan2(e.clientY - cy, e.clientX - cx) + Math.PI / 2;
    const normalized = ((theta % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    onSeekRatio(normalized / (2 * Math.PI));
  };

  return (
    <div className="relative flex items-center justify-center select-none" style={{ width: size, height: size }}>
      <svg
        width={size}
        height={size}
        onClick={handleClick}
        className="absolute inset-0 cursor-pointer"
        aria-label="Circular playback progress"
      >
        {/* Subtle track ring */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(247, 236, 223, 0.16)"
          strokeWidth={stroke}
        />
        {/* Active Ochre progress arc */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#FAD28F"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          className="transition-[stroke-dashoffset] duration-300"
        />
        {/* Scrubber dot */}
        <circle cx={knobX} cy={knobY} r={6} fill="#DEA160" stroke="#04464C" strokeWidth={2} />
      </svg>

      {/* Circular Artwork */}
      <div
        className={`w-[238px] h-[238px] rounded-full overflow-hidden border-2 border-ivory/15 shadow-polaroid bg-teal-card flex items-center justify-center transition-transform duration-700 ${
          isPlaying ? 'scale-[1.01]' : 'scale-100'
        }`}
      >
        {artworkUrl ? (
          <img
            src={artworkUrl}
            alt={title || 'Album artwork'}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-teal via-teal-deep to-purple/50 flex items-center justify-center">
            <Music2 className="w-16 h-16 text-ochre-bright/80" />
          </div>
        )}
      </div>
    </div>
  );
}
