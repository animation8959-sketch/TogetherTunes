import { NormalizedTrack } from '../../../../shared/types/index.js';
import { MusicProviderAdapter, MusicSearchOptions } from '../types.js';

/**
 * Official iTunes Search API adapter (authorized 30-second previews).
 */
export class iTunesProvider implements MusicProviderAdapter {
  readonly id = 'itunes' as const;
  readonly displayName = 'iTunes (30s Previews)';
  readonly requiresKey = false;

  isAvailable(): boolean {
    return true;
  }

  async search({ query, limit = 12 }: MusicSearchOptions): Promise<NormalizedTrack[]> {
    const url = new URL('https://itunes.apple.com/search');
    url.searchParams.set('term', query);
    url.searchParams.set('media', 'music');
    url.searchParams.set('entity', 'song');
    url.searchParams.set('limit', String(Math.min(limit, 25)));

    const res = await fetch(url.toString(), { signal: AbortSignal.timeout(7000) });
    if (!res.ok) return [];
    const data = (await res.json()) as { results?: Array<Record<string, any>> };

    return (data.results || [])
      .filter((r) => r.trackId && r.previewUrl)
      .map((r) => {
        const artwork = typeof r.artworkUrl100 === 'string'
          ? r.artworkUrl100.replace('100x100bb', '600x600bb')
          : undefined;
        return {
          id: `itunes:${r.trackId}`,
          provider: 'itunes',
          providerId: String(r.trackId),
          title: String(r.trackName || 'Untitled'),
          artist: String(r.artistName || 'Unknown Artist'),
          album: r.collectionName || undefined,
          artworkUrl: artwork,
          durationMs: 30_000, // Authorized preview clip duration
          genre: r.primaryGenreName || undefined,
          playbackType: 'preview',
          playbackUrl: String(r.previewUrl),
          previewUrl: String(r.previewUrl),
          hasSubtitles: false,
          hasWaveform: false,
          isAuthorized: true,
        } satisfies NormalizedTrack;
      });
  }
}
