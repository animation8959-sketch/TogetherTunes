import { NormalizedTrack } from '../../../../shared/types/index.js';
import { MusicProviderAdapter, MusicSearchOptions } from '../types.js';

/**
 * Official Deezer Public Search API adapter (authorized 30-second previews).
 */
export class DeezerProvider implements MusicProviderAdapter {
  readonly id = 'deezer' as const;
  readonly displayName = 'Deezer (30s Previews)';
  readonly requiresKey = false;

  isAvailable(): boolean {
    return true;
  }

  async search({ query, limit = 12 }: MusicSearchOptions): Promise<NormalizedTrack[]> {
    const url = new URL('https://api.deezer.com/search');
    url.searchParams.set('q', query);
    url.searchParams.set('limit', String(Math.min(limit, 25)));

    const res = await fetch(url.toString(), { signal: AbortSignal.timeout(7000) });
    if (!res.ok) return [];
    const data = (await res.json()) as { data?: Array<Record<string, any>> };

    return (data.data || [])
      .filter((r) => r.id && r.preview)
      .map((r) => ({
        id: `deezer:${r.id}`,
        provider: 'deezer',
        providerId: String(r.id),
        title: String(r.title || 'Untitled'),
        artist: String(r.artist?.name || 'Unknown Artist'),
        album: r.album?.title || undefined,
        artworkUrl: r.album?.cover_big || r.album?.cover_medium || undefined,
        durationMs: 30_000, // Authorized preview clip duration
        playbackType: 'preview',
        playbackUrl: String(r.preview),
        previewUrl: String(r.preview),
        hasSubtitles: false,
        hasWaveform: false,
        isAuthorized: true,
      } satisfies NormalizedTrack));
  }
}
