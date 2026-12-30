import { Howl, Howler } from 'howler';
import { NormalizedTrack } from '@shared/types';
import { resolveMediaUrl } from '../api';
import { PlaybackAdapter, PlaybackCallbacks } from './types';

/**
 * Direct & uploaded audio adapter powered by Howler.js + Web Audio analyser.
 * Keeps volume strictly local to the user's device.
 */
export class HowlerAdapter implements PlaybackAdapter {
  readonly kind = 'howler' as const;
  private howl: Howl | null = null;
  private analyser: AnalyserNode | null = null;
  private freqBuf: Uint8Array<ArrayBuffer> | null = null;
  private volume = 0.85;
  private muted = false;
  private rate = 1.0;
  private currentTrack: NormalizedTrack | null = null;
  private callbacks: PlaybackCallbacks;

  constructor(callbacks: PlaybackCallbacks) {
    this.callbacks = callbacks;
  }

  private setupAnalyser() {
    try {
      const ctx = Howler.ctx;
      if (!ctx || !Howler.masterGain || this.analyser) return;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.82;
      Howler.masterGain.connect(analyser);
      this.analyser = analyser;
      this.freqBuf = new Uint8Array(analyser.frequencyBinCount);
    } catch {
      // Cross-origin streams or restricted contexts gracefully fall back to animated waveform
    }
  }

  async load(track: NormalizedTrack, startPositionMs: number, autoPlay: boolean): Promise<void> {
    this.destroy();
    this.currentTrack = track;
    const src = resolveMediaUrl(track.playbackUrl);
    if (!src) {
      this.callbacks.onError?.('Track does not have a valid playback URL');
      return;
    }

    this.callbacks.onStatusChange?.('loading');
    this.howl = new Howl({
      src: [src],
      html5: true,
      preload: true,
      volume: this.muted ? 0 : this.volume,
      rate: this.rate,
      onload: () => {
        this.setupAnalyser();
        if (startPositionMs > 0) {
          this.seek(startPositionMs);
        }
        this.callbacks.onReady?.();
        this.callbacks.onStatusChange?.(this.howl?.playing() ? 'playing' : 'paused');
      },
      onplay: () => {
        this.setupAnalyser();
        this.callbacks.onStatusChange?.('playing');
      },
      onpause: () => this.callbacks.onStatusChange?.('paused'),
      onend: () => this.callbacks.onEnded?.(),
      onloaderror: (_id, err) => {
        this.callbacks.onStatusChange?.('error');
        this.callbacks.onError?.(`Unable to load audio (${String(err || 'source unavailable')})`);
      },
      onplayerror: () => {
        this.callbacks.onStatusChange?.('paused');
        this.callbacks.onError?.('Tap Play to enable audio playback on this device');
      },
    });

    if (autoPlay) {
      this.howl.play();
    }
  }

  async play(): Promise<void> {
    if (!this.howl) return;
    if (!this.howl.playing()) {
      this.howl.play();
    }
  }

  pause(): void {
    if (this.howl && this.howl.playing()) {
      this.howl.pause();
    }
  }

  seek(positionMs: number): void {
    if (!this.howl) return;
    const sec = Math.max(0, positionMs / 1000);
    try {
      this.howl.seek(sec);
    } catch {
      // Ignore seek before ready
    }
  }

  setVolume(volume: number): void {
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.howl) this.howl.volume(this.muted ? 0 : this.volume);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.howl) this.howl.volume(this.muted ? 0 : this.volume);
  }

  setPlaybackRate(rate: number): void {
    this.rate = Math.max(0.95, Math.min(1.05, rate));
    if (this.howl) this.howl.rate(this.rate);
  }

  getPositionMs(): number {
    if (!this.howl) return 0;
    const pos = this.howl.seek();
    return typeof pos === 'number' && Number.isFinite(pos) ? Math.round(pos * 1000) : 0;
  }

  getDurationMs(): number {
    if (!this.howl) return this.currentTrack?.durationMs || 0;
    const d = this.howl.duration();
    return Number.isFinite(d) && d > 0 ? Math.round(d * 1000) : this.currentTrack?.durationMs || 0;
  }

  isPlaying(): boolean {
    return Boolean(this.howl?.playing());
  }

  getFrequencyData(): Uint8Array | null {
    if (!this.analyser || !this.freqBuf || !this.isPlaying()) return null;
    this.analyser.getByteFrequencyData(this.freqBuf);
    return this.freqBuf;
  }

  destroy(): void {
    if (this.howl) {
      this.howl.unload();
      this.howl = null;
    }
    this.currentTrack = null;
  }
}
