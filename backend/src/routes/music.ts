import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import { Router } from 'express';
import { ProviderType } from '../../../shared/types/index.js';
import { config } from '../config.js';
import { store } from '../db/store.js';
import { AuthRequest, requireAuth } from '../middleware/auth.js';
import { uploadLimiter } from '../middleware/rateLimit.js';
import { subtitleEditSchema } from '../middleware/validation.js';
import { CacheManager } from '../music-engine/cache/CacheManager.js';
import { exportSubtitlesToSrt, exportSubtitlesToVtt, fetchLrclibLyrics } from '../music-engine/metadata/LyricsService.js';
import { musicGateway } from '../music-engine/MusicSourceGateway.js';
import { streamAudioWithRanges } from '../music-engine/playback/PlaybackRangeService.js';
import { enqueueMediaJob } from '../workers/queue.js';

const ALLOWED_EXTS = new Set(['.mp3', '.wav', '.flac', '.aac', '.m4a', '.ogg', '.opus', '.webm']);
const ALLOWED_MIME_PREFIXES = ['audio/', 'video/webm', 'application/octet-stream'];

/** Inspects file header magic bytes to reject spoofed non-audio uploads (e.g. scripts renamed to .mp3). */
function hasValidAudioMagicBytes(buf: Buffer): boolean {
  if (buf.length < 4) return false;
  const ascii4 = buf.subarray(0, 4).toString('ascii');
  if (buf.subarray(0, 3).toString('ascii') === 'ID3') return true; // MP3 ID3v2
  if (ascii4 === 'RIFF' || ascii4 === 'fLaC' || ascii4 === 'OggS') return true; // WAV/FLAC/OGG/OPUS
  if (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0) return true; // Raw MPEG/ADTS sync frame
  if (buf.length >= 8 && buf.subarray(4, 8).toString('ascii') === 'ftyp') return true; // M4A/MP4/AAC
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return true; // WebM EBML
  return false;
}

const uploadStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(config.uploadDir, { recursive: true });
    cb(null, config.uploadDir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${crypto.randomUUID()}${ALLOWED_EXTS.has(ext) ? ext : '.mp3'}`);
  },
});

const upload = multer({
  storage: uploadStorage,
  limits: { fileSize: config.maxUploadBytes },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const mimeOk = ALLOWED_MIME_PREFIXES.some((p) => file.mimetype.startsWith(p));
    if (!ALLOWED_EXTS.has(ext) || !mimeOk) {
      cb(new Error('Unsupported audio format. Allowed: MP3, WAV, FLAC, AAC, M4A, OGG, OPUS.'));
      return;
    }
    cb(null, true);
  },
});

export const musicRouter = Router();

musicRouter.get('/providers', (_req, res) => {
  res.json({ providers: musicGateway.listProviders() });
});

musicRouter.get('/search', requireAuth, async (req: AuthRequest, res) => {
  const q = String(req.query.q || '').trim();
  const provider = String(req.query.provider || 'all') as ProviderType | 'all';
  const language = String(req.query.language || '').trim() || undefined;
  const genre = String(req.query.genre || '').trim() || undefined;
  const limit = Math.min(25, Math.max(1, Number(req.query.limit || 15)));

  if (!q) {
    res.json({ tracks: [], providersUsed: [], cached: false });
    return;
  }

  const uploads = store.listTracksForUser(req.user!.id);
  const result = await musicGateway.search({ query: q, provider, language, genre, limit }, uploads);
  res.json(result);
});

musicRouter.get('/uploads', requireAuth, (req: AuthRequest, res) => {
  const tracks = store.listTracksForUser(req.user!.id).map(({ storagePath: _, ...safe }) => safe);
  res.json({ tracks });
});

musicRouter.post('/upload', requireAuth, uploadLimiter, upload.single('audio'), async (req: AuthRequest, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'Audio file is required under field name "audio"' });
    return;
  }

  try {
    const buf = fs.readFileSync(req.file.path);
    if (!hasValidAudioMagicBytes(buf)) {
      fs.unlinkSync(req.file.path);
      res.status(400).json({ error: 'Uploaded file does not appear to be valid audio data.' });
      return;
    }
    const fileHash = CacheManager.sha256(buf);
    const existing = store.findTrackByHash(fileHash);
    if (existing && existing.ownerUserId === req.user!.id) {
      fs.unlinkSync(req.file.path);
      const { storagePath: _, ...safe } = existing;
      res.json({ track: safe, duplicate: true, jobs: [] });
      return;
    }

    const rawTitle = String(req.body.title || path.basename(req.file.originalname, path.extname(req.file.originalname))).trim();
    const artist = String(req.body.artist || req.user!.displayName).trim();
    const album = String(req.body.album || 'Personal Upload').trim();
    const id = `upload:${crypto.randomUUID()}`;
    const track = store.upsertTrack({
      id,
      provider: 'upload',
      providerId: id.split(':')[1],
      title: rawTitle || 'Untitled Track',
      artist,
      album,
      durationMs: Math.max(0, Number(req.body.durationMs || 0)),
      playbackType: 'upload_range',
      playbackUrl: `/api/music/stream/${encodeURIComponent(id)}`,
      hasSubtitles: false,
      hasWaveform: false,
      isAuthorized: true,
      ownerUserId: req.user!.id,
      roomId: typeof req.body.roomId === 'string' ? req.body.roomId : undefined,
      fileHash,
      storagePath: req.file.path,
      addedBy: req.user!.id,
      addedByName: req.user!.displayName,
      addedAtMs: Date.now(),
      createdAt: new Date().toISOString(),
    });

    // Queue non-blocking FFmpeg processing + waveform job so user can play IMMEDIATELY
    const procJob = store.createJob('audio_transcode', track.id, 'Queued for FFmpeg normalization & waveform');
    await enqueueMediaJob('process_audio', { jobId: procJob.id, trackId: track.id, filePath: req.file.path });

    const { storagePath: _, ...safe } = track;
    res.status(201).json({ track: safe, duplicate: false, jobs: [procJob] });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Upload processing failed' });
  }
});

musicRouter.get('/stream/:trackId', requireAuth, (req: AuthRequest, res) => {
  const trackId = decodeURIComponent(String(req.params.trackId));
  const track = store.findTrackById(trackId);
  if (!track || !track.storagePath) {
    res.status(404).json({ error: 'Uploaded track not found' });
    return;
  }
  // Private access check: owner OR member of track's room
  const isOwner = track.ownerUserId === req.user!.id;
  const room = track.roomId ? store.findRoomById(track.roomId) : undefined;
  const isRoomMember = Boolean(room && room.memberIds.includes(req.user!.id));
  if (!isOwner && !isRoomMember) {
    res.status(403).json({ error: 'Not authorized to access this private audio file' });
    return;
  }
  streamAudioWithRanges(req, res, track.storagePath);
});

musicRouter.get('/lyrics', requireAuth, async (req: AuthRequest, res) => {
  const trackId = String(req.query.trackId || '');
  const title = String(req.query.title || '');
  const artist = String(req.query.artist || '');
  const durationMs = Number(req.query.durationMs || 0) || undefined;

  if (trackId) {
    const stored = store.getSubtitles(trackId);
    if (stored) {
      res.json({ subtitles: stored });
      return;
    }
  }
  if (!title) {
    res.json({ subtitles: null });
    return;
  }
  const lrclib = await fetchLrclibLyrics(trackId || `${artist}:${title}`, title, artist, durationMs);
  res.json({ subtitles: lrclib });
});

musicRouter.get('/:trackId', requireAuth, (req: AuthRequest, res) => {
  const track = store.findTrackById(decodeURIComponent(String(req.params.trackId)));
  if (!track) {
    res.status(404).json({ error: 'Track not found' });
    return;
  }
  const { storagePath: _, ...safe } = track;
  res.json({ track: safe });
});

musicRouter.get('/:trackId/playback', requireAuth, (req: AuthRequest, res) => {
  const track = store.findTrackById(decodeURIComponent(String(req.params.trackId)));
  if (!track) {
    res.status(404).json({ error: 'Track not found' });
    return;
  }
  res.json({
    trackId: track.id,
    playbackType: track.playbackType,
    playbackUrl: track.playbackUrl,
    durationMs: track.durationMs,
    isAuthorized: track.isAuthorized,
    supportsRanges: track.playbackType === 'upload_range',
  });
});

musicRouter.get('/:trackId/metadata', requireAuth, (req: AuthRequest, res) => {
  const track = store.findTrackById(decodeURIComponent(String(req.params.trackId)));
  if (!track) {
    res.status(404).json({ error: 'Track not found' });
    return;
  }
  res.json({
    trackId: track.id,
    title: track.title,
    artist: track.artist,
    album: track.album,
    genre: track.genre,
    durationMs: track.durationMs,
    loudnessLufs: track.loudnessLufs,
    fileHash: track.fileHash,
    provider: track.provider,
  });
});

musicRouter.get('/:trackId/waveform', requireAuth, (req: AuthRequest, res) => {
  const track = store.findTrackById(decodeURIComponent(String(req.params.trackId)));
  if (!track || !track.waveform) {
    res.json({
      waveform: {
        trackId: decodeURIComponent(String(req.params.trackId)),
        durationMs: track?.durationMs || 0,
        sampleRate: 0,
        peaks: [],
        source: 'none',
      },
    });
    return;
  }
  res.json({ waveform: track.waveform });
});

musicRouter.get('/:trackId/subtitles', requireAuth, (req: AuthRequest, res) => {
  const trackId = decodeURIComponent(String(req.params.trackId));
  const sub = store.getSubtitles(trackId);
  res.json({ subtitles: sub || null });
});

musicRouter.get('/:trackId/subtitles/export', requireAuth, (req: AuthRequest, res) => {
  const trackId = decodeURIComponent(String(req.params.trackId));
  const fmt = String(req.query.format || 'srt').toLowerCase();
  const sub = store.getSubtitles(trackId);
  if (!sub || !sub.segments.length) {
    res.status(404).json({ error: 'No timestamped subtitles available to export for this track' });
    return;
  }
  const safeName = trackId.replace(/[^a-zA-Z0-9_-]/g, '_');
  if (fmt === 'json') {
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}.json"`);
    res.json(sub);
    return;
  }
  if (fmt === 'vtt' || fmt === 'webvtt') {
    res.setHeader('Content-Type', 'text/vtt; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}.vtt"`);
    res.send(exportSubtitlesToVtt(sub.segments, sub.disclaimer || 'TogetherTunes captions'));
    return;
  }
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${safeName}.srt"`);
  res.send(exportSubtitlesToSrt(sub.segments));
});

musicRouter.put('/:trackId/subtitles', requireAuth, (req: AuthRequest, res) => {
  const trackId = decodeURIComponent(String(req.params.trackId));
  const parsed = subtitleEditSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid subtitle segments' });
    return;
  }
  const saved = store.saveSubtitles({
    trackId,
    language: parsed.data.language,
    source: 'user_edited',
    isAutoGenerated: false,
    synced: parsed.data.segments.length > 0,
    segments: parsed.data.segments,
    plainText: parsed.data.segments.map((s) => s.text).join('\n'),
    editedBy: req.user!.id,
    updatedAt: new Date().toISOString(),
  });
  res.json({ subtitles: saved });
});

musicRouter.post('/process', requireAuth, async (req: AuthRequest, res) => {
  const trackId = String(req.body.trackId || '');
  const track = store.findTrackById(trackId);
  if (!track || !track.storagePath) {
    res.status(404).json({ error: 'Processable uploaded track not found' });
    return;
  }
  const job = store.createJob('audio_transcode', track.id, 'Queued for audio processing');
  await enqueueMediaJob('process_audio', { jobId: job.id, trackId: track.id, filePath: track.storagePath });
  res.status(202).json({ job });
});
