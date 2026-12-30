import { NormalizedTrack, PlaybackStatus, RoomPlaybackState, SyncDiagnostics } from '@shared/types';
import { ClockSync } from './ClockSync';
import { HowlerAdapter } from './HowlerAdapter';
import { PlaybackAdapter, PlaybackCallbacks } from './types';
import { YouTubeAdapter } from './YouTubeAdapter';

/**
 * Unified Playback Controller orchestrating provider adapters,
 * NTP clock-offset estimation, scheduled starts, smooth rate drift correction,
 * and local-only volume / sleep fade-out.
 */
export class PlaybackController {
  private adapter: PlaybackAdapter | null = null;
  private currentTrackId: string | null = null;
  private localVolume = 0.85;
  private muted = false;
  private currentRate = 1.0;
  private scheduledTimer: ReturnType<typeof setTimeout> | null = null;
  private loadGeneration = 0; // Prevents stale async load() calls from overriding newer tracks
  private lastDriftMs = 0;
  private lastCorrection: 'none' | 'rate' | 'seek' = 'none';
  private stateVersion = 0;
  public readonly clock = new ClockSync();
  private callbacks: PlaybackCallbacks;

  constructor(callbacks: PlaybackCallbacks) {
    this.callbacks = callbacks;
  }

  private createAdapterFor(track: NormalizedTrack): PlaybackAdapter {
    if (track.playbackType === 'youtube_embed') {
      return new YouTubeAdapter(this.callbacks);
    }
    return new HowlerAdapter(this.callbacks);
  }

  async applyServerState(
    state: RoomPlaybackState,
    driftThresholdMs = 250,
    autoFadeSleep = true,
  ): Promise<void> {
    this.stateVersion = state.version;
    if (this.scheduledTimer) {
      clearTimeout(this.scheduledTimer);
      this.scheduledTimer = null;
    }

    const track = state.currentTrack;
    if (!track) {
      this.adapter?.destroy();
      this.adapter = null;
      this.currentTrackId = null;
      this.callbacks.onStatusChange?.('idle');
      return;
    }

    const targetKind = track.playbackType === 'youtube_embed' ? 'youtube' : 'howler';
    const trackChanged = this.currentTrackId !== track.id || this.adapter?.kind !== targetKind;

    const serverNow = this.clock.serverNowMs();
    const waitMs = state.scheduledStartAtMs ? state.scheduledStartAtMs - serverNow : 0;
    const anchor = state.scheduledStartAtMs && serverNow < state.scheduledStartAtMs
      ? state.scheduledStartAtMs
      : state.serverTimestampMs;
    const elapsed = state.status === 'playing' ? Math.max(0, serverNow - anchor) : 0;
    const targetPos = state.positionMs + elapsed;

    if (trackChanged) {
      const gen = ++this.loadGeneration;
      this.adapter?.destroy();
      const nextAdapter = this.createAdapterFor(track);
      this.adapter = nextAdapter;
      this.currentTrackId = track.id;
      nextAdapter.setVolume(this.localVolume);
      nextAdapter.setMuted(this.muted);
      await nextAdapter.load(track, targetPos, state.status === 'playing' && waitMs <= 30);
      // Abort stale apply if another song switch arrived while loading
      if (gen !== this.loadGeneration) {
        nextAdapter.destroy();
        return;
      }
    }

    if (state.status === 'playing') {
      if (waitMs > 30 && waitMs < 4000) {
        this.adapter?.seek(state.positionMs);
        this.scheduledTimer = setTimeout(() => {
          this.adapter?.play();
        }, waitMs);
      } else {
        await this.adapter?.play();
        this.correctDrift(targetPos, driftThresholdMs);
      }
    } else {
      this.adapter?.pause();
      if (!trackChanged) {
        this.adapter?.seek(targetPos);
      }
    }

    this.applySleepFade(state, autoFadeSleep);
  }

  /**
   * Intelligent drift correction:
   * - < 80ms: untouched (imperceptible)
   * - 80ms .. driftThresholdMs * 2: gentle playbackRate nudge (0.98x / 1.02x) — zero glitch!
   * - > driftThresholdMs * 2 (or > 800ms): clean hard seek back into lockstep
   */
  correctDrift(expectedPosMs: number, driftThresholdMs = 250): number {
    if (!this.adapter || !this.adapter.isPlaying()) {
      this.lastCorrection = 'none';
      return 0;
    }
    const actual = this.adapter.getPositionMs();
    const diff = expectedPosMs - actual; // positive => behind server
    const abs = Math.abs(diff);
    this.lastDriftMs = Math.round(diff);

    if (abs < 80) {
      this.currentRate = 1.0;
      this.adapter.setPlaybackRate(1.0);
      this.lastCorrection = 'none';
    } else if (abs <= Math.max(driftThresholdMs * 2.5, 800) && this.adapter.kind === 'howler') {
      this.currentRate = diff > 0 ? 1.02 : 0.98;
      this.adapter.setPlaybackRate(this.currentRate);
      this.lastCorrection = 'rate';
    } else if (abs > Math.max(driftThresholdMs, 250)) {
      this.currentRate = 1.0;
      this.adapter.setPlaybackRate(1.0);
      this.adapter.seek(expectedPosMs);
      this.lastCorrection = 'seek';
    }
    return this.lastDriftMs;
  }

  applySleepFade(state: RoomPlaybackState, enabled: boolean): void {
    if (!this.adapter) return;
    if (!enabled || !state.sleepTimerEndsAtMs || this.muted) {
      this.adapter.setVolume(this.localVolume);
      return;
    }
    const remain = state.sleepTimerEndsAtMs - this.clock.serverNowMs();
    if (remain > 0 && remain < 60_000) {
      this.adapter.setVolume(Math.max(0.02, this.localVolume * (remain / 60_000)));
    } else {
      this.adapter.setVolume(this.localVolume);
    }
  }

  setLocalVolume(vol: number): void {
    this.localVolume = Math.max(0, Math.min(1, vol));
    this.adapter?.setVolume(this.localVolume);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.adapter?.setMuted(muted);
  }

  getLocalVolume(): number {
    return this.localVolume;
  }

  isMuted(): boolean {
    return this.muted;
  }

  getPositionMs(): number {
    return this.adapter?.getPositionMs() || 0;
  }

  getDurationMs(): number {
    return this.adapter?.getDurationMs() || 0;
  }

  getFrequencyData(): Uint8Array | null {
    return this.adapter?.getFrequencyData?.() || null;
  }

  getDiagnostics(): SyncDiagnostics {
    return {
      rttMs: this.clock.getRttMs(),
      clockOffsetMs: this.clock.getOffsetMs(),
      driftMs: this.lastDriftMs,
      correctionMode: this.lastCorrection,
      playbackRate: this.currentRate,
      stateVersion: this.stateVersion,
      adapter: this.adapter?.kind || 'none',
      bufferHealth: this.adapter?.isPlaying() ? 100 : 0,
      samples: this.clock.getSampleCount(),
      lastSyncAtMs: Date.now(),
    };
  }

  destroy(): void {
    if (this.scheduledTimer) clearTimeout(this.scheduledTimer);
    this.adapter?.destroy();
    this.adapter = null;
    this.currentTrackId = null;
  }
}

export type { PlaybackStatus };
