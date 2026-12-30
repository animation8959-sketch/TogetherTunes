import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import http from 'http';
import { config } from './config.js';
import { store } from './db/store.js';
import { apiLimiter } from './middleware/rateLimit.js';
import { authRouter } from './routes/auth.js';
import { jobsRouter, subtitlesRouter } from './routes/jobs.js';
import { musicRouter } from './routes/music.js';
import { roomsRouter } from './routes/rooms.js';
import { socialRouter } from './routes/social.js';
import { attachRoomSocket } from './sockets/roomSocket.js';
import { initMediaWorker } from './workers/audioWorker.js';
import { initJobQueue } from './workers/queue.js';

const app = express();
const server = http.createServer(app);

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(
  cors({
    origin: config.corsOrigins.includes('*') ? true : config.corsOrigins,
    credentials: true,
  }),
);
app.use(express.json({ limit: '2mb' }));
app.use('/api', apiLimiter);

const queueInfo = initJobQueue();
initMediaWorker();

app.get('/api/health', async (_req, res) => {
  let pgHealthy: boolean | null = null;
  if (store.pgPool) {
    try {
      await store.pgPool.query('SELECT 1');
      pgHealthy = true;
    } catch {
      pgHealthy = false;
    }
  }
  res.json({
    status: pgHealthy === false ? 'degraded' : 'ok',
    service: 'togethertunes-backend',
    version: '2.0.0',
    queueMode: queueInfo.mode,
    databaseMode: store.pgPool ? 'postgresql' : 'local_json_store',
    databaseHealthy: pgHealthy ?? true,
    youtubeConfigured: Boolean(config.youtubeApiKey),
    timestampMs: Date.now(),
  });
});

app.use('/api/auth', authRouter);
app.use('/api/rooms', roomsRouter);
app.use('/api/music', musicRouter);
app.use('/api/subtitles', subtitlesRouter);
app.use('/api/jobs', jobsRouter);
app.use('/api', socialRouter);

// Global JSON error handler (handles multer limit/filter errors cleanly)
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const status = err?.statusCode || (err?.code === 'LIMIT_FILE_SIZE' ? 413 : 400);
  res.status(status).json({ error: err?.message || 'Unexpected server error' });
});

const io = attachRoomSocket(server);
app.set('io', io);

server.listen(config.port, '0.0.0.0', () => {
  console.log(`TogetherTunes v2.0 backend listening on http://localhost:${config.port} (queue=${queueInfo.mode})`);
});
