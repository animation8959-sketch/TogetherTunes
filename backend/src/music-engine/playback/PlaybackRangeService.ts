import fs from 'fs';
import { Request, Response } from 'express';

const MIME_MAP: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.wav': 'audio/wav',
  '.flac': 'audio/flac',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/ogg; codecs=opus',
  '.webm': 'audio/webm',
};

/**
 * Streams authorized user-owned audio files with full HTTP Range (206 Partial Content)
 * support for fast mobile/desktop seeking and low memory usage.
 */
export function streamAudioWithRanges(req: Request, res: Response, filePath: string): void {
  if (!fs.existsSync(filePath)) {
    res.status(404).json({ error: 'Audio file not found' });
    return;
  }

  const stat = fs.statSync(filePath);
  const total = stat.size;
  const ext = filePath.slice(filePath.lastIndexOf('.')).toLowerCase();
  const contentType = MIME_MAP[ext] || 'application/octet-stream';
  const range = req.headers.range;

  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Type', contentType);
  res.setHeader('Cache-Control', 'private, max-age=3600');

  if (!range) {
    res.status(200).setHeader('Content-Length', total);
    fs.createReadStream(filePath).pipe(res);
    return;
  }

  const m = /^bytes=(\d*)-(\d*)$/.exec(range);
  if (!m) {
    res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
    return;
  }

  const start = m[1] ? Number(m[1]) : 0;
  const end = m[2] ? Math.min(total - 1, Number(m[2])) : total - 1;
  if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= total) {
    res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
    return;
  }

  const chunkSize = end - start + 1;
  res.status(206);
  res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
  res.setHeader('Content-Length', chunkSize);
  fs.createReadStream(filePath, { start, end }).pipe(res);
}
