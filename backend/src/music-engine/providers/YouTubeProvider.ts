import { NormalizedTrack } from '../../../../shared/types/index.js';
import { config } from '../../config.js';
import { MusicProviderAdapter, MusicSearchOptions } from '../types.js';

function parseIsoDurationMs(iso: string): number {
  const m = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(iso || '');
  if (!m) return 0;
  const h = Number(m[1] || 0);
  const min = Number(m[2] || 0);
  const s = Number(m[3] || 0);
  return (h * 3600 + min * 60 + s) * 1000;
}

/**
 * Official YouTube Data API v3 search + official IFrame Player embed reference.
 * COMPLIANCE NOTE: Never extracts, rips, downloads, or converts YouTube audio to MP3.
 * Clients play using the official YouTube IFrame Player API SDK only.
 */
export class YouTubeProvider implements MusicProviderAdapter {
  readonly id = 'youtube' as const;
  readonly displayName = 'YouTube (Official Embed)';
  readonly requiresKey = true;

  isAvailable(): boolean {
    return Boolean(config.youtubeApiKey);
  }

  async search({ query, limit = 10 }: MusicSearchOptions): Promise<NormalizedTrack[]> {
    if (!config.youtubeApiKey) return [];
    const searchUrl = new URL('https://www.googleapis.com/youtube/v3/search');
    searchUrl.searchParams.set('part', 'snippet');
    searchUrl.searchParams.set('type', 'video');
    searchUrl.searchParams.set('videoEmbeddable', 'true');
    searchUrl.searchParams.set('videoCategoryId', '10'); // Music
    searchUrl.searchParams.set('maxResults', String(Math.min(limit, 20)));
    searchUrl.searchParams.set('q', query);
    searchUrl.searchParams.set('key', config.youtubeApiKey);

    const res = await fetch(searchUrl.toString(), { signal: AbortSignal.timeout(7000) });
    if (!res.ok) return [];
    const data = (await res.json()) as { items?: Array<Record<string, any>> };
    const items = (data.items || []).filter((it) => it.id?.videoId);
    if (items.length === 0) return [];

    // Fetch exact durations via videos endpoint
    const ids = items.map((it) => it.id.videoId).join(',');
    const durMap = new Map<string, number>();
    try {
      const detailsUrl = new URL('https://www.googleapis.com/youtube/v3/videos');
      detailsUrl.searchParams.set('part', 'contentDetails');
      detailsUrl.searchParams.set('id', ids);
      detailsUrl.searchParams.set('key', config.youtubeApiKey);
      const detRes = await fetch(detailsUrl.toString(), { signal: AbortSignal.timeout(7000) });
      if (detRes.ok) {
        const detData = (await detRes.json()) as { items?: Array<Record<string, any>> };
        for (const d of detData.items || []) {
          durMap.set(String(d.id), parseIsoDurationMs(String(d.contentDetails?.duration || '')));
        }
      }
    } catch {
      // Duration remains 0 until official IFrame player reports getDuration()
    }

    return items.map((it) => {
      const vid = String(it.id.videoId);
      const sn = it.snippet || {};
      return {
        id: `youtube:${vid}`,
        provider: 'youtube',
        providerId: vid,
        title: String(sn.title || 'YouTube Video'),
        artist: String(sn.channelTitle || 'YouTube Music'),
        artworkUrl: sn.thumbnails?.high?.url || sn.thumbnails?.medium?.url || undefined,
        durationMs: durMap.get(vid) || 0,
        playbackType: 'youtube_embed',
        playbackUrl: `youtube:${vid}`,
        hasSubtitles: false,
        hasWaveform: false,
        isAuthorized: true,
      } satisfies NormalizedTrack;
    });
  }
}
