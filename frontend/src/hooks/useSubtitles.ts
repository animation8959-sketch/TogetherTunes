import { useCallback, useEffect, useMemo, useState } from 'react';
import { NormalizedTrack, ProcessingJob, TrackSubtitles } from '@shared/types';
import { apiFetch } from '../services/api';
import { findActiveSubtitle } from '../services/playback/SubtitleController';

/**
 * Fetches synchronized lyrics (LRCLIB) or Faster-Whisper auto-captions,
 * tracks active playback line & word in real time, and lets users trigger
 * or edit subtitles cleanly.
 */
export function useSubtitles(track: NormalizedTrack | null, positionMs: number) {
  const [subtitles, setSubtitles] = useState<TrackSubtitles | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeJob, setActiveJob] = useState<ProcessingJob | null>(null);

  const loadSubtitles = useCallback(async (t: NormalizedTrack | null) => {
    if (!t) {
      setSubtitles(null);
      return;
    }
    setLoading(true);
    try {
      const params = new URLSearchParams({
        trackId: t.id,
        title: t.title,
        artist: t.artist,
        durationMs: String(t.durationMs || 0),
      });
      const res = await apiFetch<{ subtitles: TrackSubtitles | null }>(`/api/music/lyrics?${params.toString()}`);
      setSubtitles(res.subtitles);
    } catch {
      setSubtitles(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSubtitles(track);
  }, [track?.id, loadSubtitles]);

  // Poll active Whisper caption job if running
  useEffect(() => {
    if (!activeJob || activeJob.status === 'completed' || activeJob.status === 'failed') return;
    const t = setInterval(async () => {
      try {
        const res = await apiFetch<{ job: ProcessingJob }>(`/api/jobs/${activeJob.id}`);
        setActiveJob(res.job);
        if (res.job.status === 'completed' && track) {
          await loadSubtitles(track);
        }
      } catch {
        clearInterval(t);
      }
    }, 1800);
    return () => clearInterval(t);
  }, [activeJob, track, loadSubtitles]);

  const generateWhisperCaptions = useCallback(async (language?: string) => {
    if (!track) return;
    const res = await apiFetch<{ job: ProcessingJob }>('/api/subtitles/generate', {
      method: 'POST',
      body: JSON.stringify({ trackId: track.id, language }),
    });
    setActiveJob(res.job);
  }, [track]);

  const saveEditedSubtitles = useCallback(async (segments: TrackSubtitles['segments'], language = 'en') => {
    if (!track) return;
    const res = await apiFetch<{ subtitles: TrackSubtitles }>(
      `/api/music/${encodeURIComponent(track.id)}/subtitles`,
      { method: 'PUT', body: JSON.stringify({ language, segments }) },
    );
    setSubtitles(res.subtitles);
  }, [track]);

  const activeMatch = useMemo(
    () => findActiveSubtitle(subtitles?.segments || [], positionMs),
    [subtitles?.segments, positionMs],
  );

  return {
    subtitles,
    loading,
    activeJob,
    activeMatch,
    generateWhisperCaptions,
    saveEditedSubtitles,
    reload: () => loadSubtitles(track),
  };
}
