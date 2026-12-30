import { Router } from 'express';
import { store } from '../db/store.js';
import { AuthRequest, requireAuth } from '../middleware/auth.js';
import { enqueueMediaJob } from '../workers/queue.js';

export const jobsRouter = Router();
jobsRouter.use(requireAuth);

jobsRouter.get('/:jobId', (req, res) => {
  const job = store.getJob(String(req.params.jobId));
  if (!job) {
    res.status(404).json({ error: 'Job not found' });
    return;
  }
  res.json({ job });
});

export const subtitlesRouter = Router();
subtitlesRouter.use(requireAuth);

subtitlesRouter.post('/generate', async (req: AuthRequest, res) => {
  const trackId = String(req.body.trackId || '');
  const language = typeof req.body.language === 'string' ? req.body.language : undefined;
  const track = store.findTrackById(trackId);
  if (!track || !track.storagePath) {
    res.status(404).json({
      error: 'Automatic Faster-Whisper captions are only supported for authorized user-uploaded audio files.',
    });
    return;
  }
  const job = store.createJob('subtitle_generate', track.id, 'Queued for Faster-Whisper auto-captions');
  await enqueueMediaJob('generate_subtitles', {
    jobId: job.id,
    trackId: track.id,
    filePath: track.storagePath,
    language,
  });
  res.status(202).json({ job });
});
