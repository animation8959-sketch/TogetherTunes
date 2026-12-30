import { Queue } from 'bullmq';
import IORedis from 'ioredis';
import { config } from '../config.js';

export type JobName = 'process_audio' | 'generate_subtitles' | 'generate_waveform';

let bullQueue: Queue | null = null;
let redisHealthy = false;
let localRunner: ((name: JobName, data: Record<string, any>) => Promise<void>) | null = null;

export function registerLocalJobRunner(fn: (name: JobName, data: Record<string, any>) => Promise<void>): void {
  localRunner = fn;
}

export function initJobQueue(): { mode: 'bullmq' | 'in_process' } {
  if (!config.redisUrl) {
    return { mode: 'in_process' };
  }
  try {
    const conn = new IORedis(config.redisUrl, {
      maxRetriesPerRequest: null,
      lazyConnect: true,
      retryStrategy: () => null, // Fail fast to fallback queue if Redis isn't running locally
    });
    conn.on('error', () => {
      redisHealthy = false;
    });
    conn.on('ready', () => {
      redisHealthy = true;
    });
    bullQueue = new Queue('togethertunes-media', {
      connection: conn as any,
      defaultJobOptions: {
        attempts: 3,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: 100,
        removeOnFail: 200,
      },
    });
    return { mode: 'bullmq' };
  } catch {
    redisHealthy = false;
    return { mode: 'in_process' };
  }
}

export async function enqueueMediaJob(name: JobName, data: Record<string, any>): Promise<string> {
  if (bullQueue && redisHealthy) {
    const added = await bullQueue.add(name, data, { jobId: data.jobId });
    return String(added.id || data.jobId);
  }
  // Graceful non-blocking background execution when Redis is unavailable
  if (localRunner) {
    setImmediate(() => {
      localRunner!(name, data).catch(() => {});
    });
  }
  return String(data.jobId || 'local');
}
