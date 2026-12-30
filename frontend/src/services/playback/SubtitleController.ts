import { SubtitleSegment, SubtitleWord } from '@shared/types';

export interface ActiveSubtitleMatch {
  segmentIndex: number;
  segment: SubtitleSegment | null;
  wordIndex: number;
  word: SubtitleWord | null;
}

/**
 * Playback-position-driven subtitle synchronization controller.
 * Uses binary search for O(log n) lookup with zero independent timer drift.
 */
export function findActiveSubtitle(
  segments: SubtitleSegment[],
  positionMs: number,
): ActiveSubtitleMatch {
  if (!segments.length) {
    return { segmentIndex: -1, segment: null, wordIndex: -1, word: null };
  }

  let lo = 0;
  let hi = segments.length - 1;
  let found = -1;

  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const seg = segments[mid];
    if (positionMs >= seg.startMs && positionMs <= seg.endMs) {
      found = mid;
      break;
    }
    if (positionMs < seg.startMs) {
      hi = mid - 1;
    } else {
      lo = mid + 1;
    }
  }

  // Between segments: keep the most recently passed line lightly active
  if (found === -1) {
    found = Math.max(-1, hi);
  }
  const segment = found >= 0 ? segments[found] : null;
  let wordIndex = -1;
  let word: SubtitleWord | null = null;

  if (segment?.words?.length) {
    for (let i = 0; i < segment.words.length; i++) {
      const w = segment.words[i];
      if (positionMs >= w.startMs && positionMs <= w.endMs) {
        wordIndex = i;
        word = w;
        break;
      }
      if (positionMs > w.endMs) wordIndex = i;
    }
    if (wordIndex >= 0 && !word) word = segment.words[wordIndex];
  }

  return { segmentIndex: found, segment, wordIndex, word };
}

export function formatTimeMs(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}
