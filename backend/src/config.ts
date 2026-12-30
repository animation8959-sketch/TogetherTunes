import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

const rootDir = path.resolve(process.cwd());

export const config = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  jwtSecret: process.env.JWT_SECRET || 'togethertunes-dev-secret-change-in-production',
  corsOrigins: (process.env.CORS_ORIGIN || 'http://localhost:5173,http://localhost:4000')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  databaseUrl: process.env.DATABASE_URL || '',
  redisUrl: process.env.REDIS_URL || '',
  dataDir: path.resolve(process.env.DATA_DIR || path.join(rootDir, 'data')),
  uploadDir: path.resolve(process.env.UPLOAD_DIR || path.join(rootDir, 'data', 'uploads')),
  maxUploadBytes: Number(process.env.MAX_UPLOAD_MB || 50) * 1024 * 1024,
  audioServiceUrl: process.env.AUDIO_SERVICE_URL || 'http://localhost:8001',
  subtitleServiceUrl: process.env.SUBTITLE_SERVICE_URL || 'http://localhost:8002',
  internalServiceToken: process.env.INTERNAL_SERVICE_TOKEN || '',
  youtubeApiKey: process.env.YOUTUBE_API_KEY || '',
  googleClientId: process.env.GOOGLE_CLIENT_ID || '',
  audiusApiHost: process.env.AUDIUS_API_HOST || 'https://discoveryprovider.audius.co',
  audiusAppName: process.env.AUDIUS_APP_NAME || 'TogetherTunes',
  lrclibApiUrl: process.env.LRCLIB_API_URL || 'https://lrclib.net/api',
  scheduledStartLeadMs: Number(process.env.SCHEDULED_START_LEAD_MS || 300),
  maxHistoryPerRoom: 100,
  maxQueuePerRoom: 200,
};
