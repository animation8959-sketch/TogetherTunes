import { NormalizedTrack, PlaybackStatus } from '@shared/types';

export interface PlaybackCallbacks {
  onStatusChange?: (status: PlaybackStatus) => void;
  onTimeUpdate?: (positionMs: number, durationMs: number) => void;
  onEnded?: () => void;
  onError?: (message: string) => void;
  onReady?: () => void;
}

export interface PlaybackAdapter {
  readonly kind: 'howler' | 'youtube';
  load(track: NormalizedTrack, startPositionMs: number, autoPlay: boolean): Promise<void>;
  play(): Promise<void>;
  pause(): void;
  seek(positionMs: number): void;
  setVolume(volume: number): void;
  setMuted(muted: boolean): void;
  setPlaybackRate(rate: number): void;
  getPositionMs(): number;
  getDurationMs(): number;
  isPlaying(): boolean;
  getFrequencyData?(): Uint8Array | null;
  destroy(): void;
}
