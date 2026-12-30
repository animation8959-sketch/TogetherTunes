import { NormalizedTrack } from '@shared/types';
import { PlaybackAdapter, PlaybackCallbacks } from './types';

declare global {
  interface Window {
    YT?: any;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<void> | null = null;

function loadYouTubeIframeApi(): Promise<void> {
  if (window.YT?.Player) return Promise.resolve();
  if (ytApiPromise) return ytApiPromise;

  ytApiPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
    const prevReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prevReady?.();
      resolve();
    };
    if (!existing) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      tag.onerror = () => reject(new Error('Failed to load official YouTube IFrame Player API'));
      document.head.appendChild(tag);
    }
  });
  return ytApiPromise;
}

/**
 * Official YouTube IFrame Player API SDK Adapter.
 * FIX vs v1 APK: v1 listed YouTube results with zero YT.Player support.
 * COMPLIANCE: Uses ONLY the official YouTube embedded player — never rips or extracts audio.
 */
export class YouTubeAdapter implements PlaybackAdapter {
  readonly kind = 'youtube' as const;
  private player: any = null;
  private containerId = 'tt-yt-player-host';
  private volume = 85;
  private muted = false;
  private ready = false;
  private currentTrack: NormalizedTrack | null = null;
  private callbacks: PlaybackCallbacks;

  constructor(callbacks: PlaybackCallbacks) {
    this.callbacks = callbacks;
  }

  private ensureHostElement(): HTMLElement {
    let el = document.getElementById(this.containerId);
    if (!el) {
      el = document.createElement('div');
      el.id = this.containerId;
      // Keep visible as compact compliant embed slot (never spoof or hide illegally)
      el.style.position = 'fixed';
      el.style.bottom = '84px';
      el.style.right = '16px';
      el.style.width = '220px';
      el.style.height = '124px';
      el.style.zIndex = '35';
      el.style.borderRadius = '14px';
      el.style.overflow = 'hidden';
      el.style.boxShadow = '0 12px 30px rgba(49, 41, 44, 0.35)';
      el.style.border = '1px solid rgba(247, 236, 223, 0.25)';
      el.style.background = '#033A43';
      document.body.appendChild(el);
    }
    return el;
  }

  async load(track: NormalizedTrack, startPositionMs: number, autoPlay: boolean): Promise<void> {
    this.currentTrack = track;
    const videoId = track.playbackUrl.startsWith('youtube:')
      ? track.playbackUrl.slice('youtube:'.length)
      : track.providerId;

    if (!videoId) {
      this.callbacks.onError?.('Invalid YouTube video identifier');
      return;
    }

    this.callbacks.onStatusChange?.('loading');
    try {
      await loadYouTubeIframeApi();
    } catch (err: any) {
      this.callbacks.onStatusChange?.('error');
      this.callbacks.onError?.(err?.message || 'YouTube player unavailable');
      return;
    }

    const host = this.ensureHostElement();
    if (this.player && this.ready) {
      const startSec = Math.max(0, startPositionMs / 1000);
      if (autoPlay) this.player.loadVideoById({ videoId, startSeconds: startSec });
      else this.player.cueVideoById({ videoId, startSeconds: startSec });
      this.callbacks.onReady?.();
      return;
    }

    this.player = new window.YT.Player(host, {
      videoId,
      playerVars: {
        autoplay: autoPlay ? 1 : 0,
        start: Math.floor(Math.max(0, startPositionMs / 1000)),
        rel: 0,
        modestbranding: 1,
        playsinline: 1,
      },
      events: {
        onReady: () => {
          this.ready = true;
          this.player.setVolume(this.volume);
          if (this.muted) this.player.mute();
          this.callbacks.onReady?.();
          if (autoPlay) this.player.playVideo();
        },
        onStateChange: (event: any) => {
          const st = event.data;
          if (st === window.YT.PlayerState.PLAYING) this.callbacks.onStatusChange?.('playing');
          else if (st === window.YT.PlayerState.PAUSED) this.callbacks.onStatusChange?.('paused');
          else if (st === window.YT.PlayerState.BUFFERING) this.callbacks.onStatusChange?.('buffering');
          else if (st === window.YT.PlayerState.ENDED) this.callbacks.onEnded?.();
        },
        onError: () => {
          this.callbacks.onStatusChange?.('error');
          this.callbacks.onError?.('This YouTube video cannot be played in embedded mode');
        },
      },
    });
  }

  async play(): Promise<void> {
    if (this.ready && this.player?.playVideo) this.player.playVideo();
  }

  pause(): void {
    if (this.ready && this.player?.pauseVideo) this.player.pauseVideo();
  }

  seek(positionMs: number): void {
    if (this.ready && this.player?.seekTo) {
      this.player.seekTo(Math.max(0, positionMs / 1000), true);
    }
  }

  setVolume(volume: number): void {
    this.volume = Math.round(Math.max(0, Math.min(1, volume)) * 100);
    if (this.ready && this.player?.setVolume) this.player.setVolume(this.volume);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (!this.ready || !this.player) return;
    if (muted) this.player.mute?.();
    else this.player.unMute?.();
  }

  setPlaybackRate(rate: number): void {
    // Official YouTube SDK only supports discrete rates; avoid jarring rate jumps
    if (this.ready && this.player?.setPlaybackRate && Math.abs(rate - 1.0) < 0.04) {
      this.player.setPlaybackRate(1.0);
    }
  }

  getPositionMs(): number {
    if (!this.ready || !this.player?.getCurrentTime) return 0;
    return Math.round((this.player.getCurrentTime() || 0) * 1000);
  }

  getDurationMs(): number {
    if (!this.ready || !this.player?.getDuration) return this.currentTrack?.durationMs || 0;
    const d = (this.player.getDuration() || 0) * 1000;
    return d > 0 ? Math.round(d) : this.currentTrack?.durationMs || 0;
  }

  isPlaying(): boolean {
    if (!this.ready || !this.player?.getPlayerState || !window.YT) return false;
    return this.player.getPlayerState() === window.YT.PlayerState.PLAYING;
  }

  destroy(): void {
    if (this.player?.destroy) {
      try {
        this.player.destroy();
      } catch {
        // Ignore teardown issues
      }
    }
    this.player = null;
    this.ready = false;
    const el = document.getElementById(this.containerId);
    if (el) el.remove();
  }
}
