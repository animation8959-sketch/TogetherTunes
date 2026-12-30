import { NormalizedTrack, ProviderType } from '../../../shared/types/index.js';
import { musicCache } from './cache/CacheManager.js';
import { errorRecovery } from './ErrorRecoveryService.js';
import { AudiusProvider } from './providers/AudiusProvider.js';
import { DeezerProvider } from './providers/DeezerProvider.js';
import { iTunesProvider } from './providers/iTunesProvider.js';
import { YouTubeProvider } from './providers/YouTubeProvider.js';
import { MusicProviderAdapter, MusicSearchOptions } from './types.js';

/**
 * Centralized authorized music source gateway using the provider adapter pattern.
 * New licensed providers can be registered without modifying the player or sync engine.
 */
export class MusicSourceGateway {
  private readonly providers = new Map<ProviderType, MusicProviderAdapter>();

  constructor() {
    this.register(new AudiusProvider());
    this.register(new iTunesProvider());
    this.register(new DeezerProvider());
    this.register(new YouTubeProvider());
  }

  register(adapter: MusicProviderAdapter): void {
    this.providers.set(adapter.id, adapter);
  }

  listProviders() {
    return Array.from(this.providers.values()).map((p) => ({
      id: p.id,
      displayName: p.displayName,
      available: p.isAvailable(),
      requiresKey: p.requiresKey,
    })).concat([
      {
        id: 'upload',
        displayName: 'Your Uploads (MP3/WAV/FLAC/AAC/OGG)',
        available: true,
        requiresKey: false,
      },
    ]);
  }

  async search(
    options: MusicSearchOptions & { provider?: ProviderType | 'all' },
    uploadTracks: NormalizedTrack[] = [],
  ): Promise<{ tracks: NormalizedTrack[]; providersUsed: string[]; cached: boolean }> {
    const q = options.query.trim();
    if (!q) return { tracks: [], providersUsed: [], cached: false };

    const target = options.provider || 'all';
    const qLower = q.toLowerCase();
    const matchedUploads = (target === 'all' || target === 'upload')
      ? uploadTracks.filter((t) =>
          t.title.toLowerCase().includes(qLower) ||
          t.artist.toLowerCase().includes(qLower) ||
          (t.album || '').toLowerCase().includes(qLower) ||
          (t.genre || '').toLowerCase().includes(qLower),
        )
      : [];

    if (target === 'upload') {
      return { tracks: matchedUploads, providersUsed: ['upload'], cached: false };
    }

    const cacheKey = `search:${target}:${qLower}:${options.limit || 12}:${options.genre || ''}:${options.language || ''}`;
    const cached = musicCache.get<{ tracks: NormalizedTrack[]; providersUsed: string[] }>(cacheKey);
    if (cached) {
      return {
        tracks: [...matchedUploads, ...cached.tracks],
        providersUsed: cached.providersUsed,
        cached: true,
      };
    }

    const activeAdapters = Array.from(this.providers.values()).filter(
      (p) => p.isAvailable() && (target === 'all' || p.id === target),
    );

    const searchQuery = [q, options.genre, options.language].filter(Boolean).join(' ').trim();
    const results = await Promise.all(
      activeAdapters.map(async (adapter) => {
        const tracks = await errorRecovery.withFallback(
          `provider:${adapter.id}`,
          () => adapter.search({ ...options, query: searchQuery }),
          [],
          8000,
        );
        return { id: adapter.id, tracks };
      }),
    );

    const externalTracks: NormalizedTrack[] = [];
    const providersUsed: string[] = matchedUploads.length > 0 ? ['upload'] : [];
    const seen = new Set<string>();

    for (const r of results) {
      if (r.tracks.length > 0) providersUsed.push(r.id);
      for (const t of r.tracks) {
        if (!seen.has(t.id)) {
          seen.add(t.id);
          externalTracks.push(t);
        }
      }
    }

    // Prioritize full streams (Audius) & official YouTube embeds before 30s previews
    externalTracks.sort((a, b) => {
      const rank = (t: NormalizedTrack) =>
        t.playbackType === 'stream' ? 0 : t.playbackType === 'youtube_embed' ? 1 : 2;
      return rank(a) - rank(b);
    });

    musicCache.set(cacheKey, { tracks: externalTracks, providersUsed }, 5 * 60 * 1000);
    return {
      tracks: [...matchedUploads, ...externalTracks],
      providersUsed,
      cached: false,
    };
  }
}

export const musicGateway = new MusicSourceGateway();
