import { NormalizedTrack } from '../../../../shared/types/index.js';
import { config } from '../../config.js';
import { MusicProviderAdapter, MusicSearchOptions } from '../types.js';

/**
 * Authorized full-length music streaming via Audius open discovery API.
 */
export class AudiusProvider implements MusicProviderAdapter {
  readonly id = 'audius' as const;
  readonly displayName = 'Audius (Full Streams)';
  readonly requiresKey = false;

  isAvailable(): boolean {
    return true;
  }

  async search({ query, limit = 12 }: MusicSearchOptions): Promise<NormalizedTrack[]> {
    const url = new URL(`${config.audiusApiHost}/v1/tracks/search`);
    url.searchParams.set('query', query);
    url.searchParams.set('app_name', config.audiusAppName);
    url.searchParams.set('limit', String(Math.min(limit, 25)));

    const res = await fetch(url.toString(), { signal: AbortSignal.timeout(7000) });
    if (!res.ok) return [];
    const data = (await res.json()) as { data?: Array<Record<string, any>> };
    const rows = data.data || [];

    return rows
      .filter((r) => r.id && r.is_streamable !== false)
      .map((r) => {
        const streamUrl = `${config.audiusApiHost}/v1/tracks/${encodeURIComponent(String(r.id))}/stream?app_name=${encodeURIComponent(config.audiusAppName)}`;
        const art = r.artwork?.['480x480'] || r.artwork?.['150x150'] || undefined;
        return {
          id: `audius:${r.id}`,
          provider: 'audius',
          providerId: String(r.id),
          title: String(r.title || 'Untitled'),
          artist: String(r.user?.name || r.user?.handle || 'Unknown Artist'),
          album: r.genre ? `${r.genre}` : undefined,
          artworkUrl: art,
          durationMs: Math.max(0, Number(r.duration || 0) * 1000),
          genre: r.genre || undefined,
          playbackType: 'stream',
          playbackUrl: streamUrl,
          hasSubtitles: false,
          hasWaveform: false,
          isAuthorized: true,
        } satisfies NormalizedTrack;
      });
  }
}
