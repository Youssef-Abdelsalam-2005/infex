import { Queue, Worker, QueueEvents } from 'bullmq';
import { env } from './config';
import IORedis from 'ioredis';

const connection = new IORedis(env.REDIS_URL, {
  maxRetriesPerRequest: null,
});

export const queues = {
  parser: new Queue('parser', { connection }),
  preprocessor: new Queue('preprocessor', { connection }),
  chunker: new Queue('chunker', { connection }),
  contextEnricher: new Queue('context-enricher', { connection }),
  embedder: new Queue('embedder', { connection }),
  vlm: new Queue('vlm', { connection }),
};

export const queueEvents = {
  parser: new QueueEvents('parser', { connection }),
  preprocessor: new QueueEvents('preprocessor', { connection }),
  chunker: new QueueEvents('chunker', { connection }),
  contextEnricher: new QueueEvents('context-enricher', { connection }),
  embedder: new QueueEvents('embedder', { connection }),
};

export const dlq = new Queue('dead-letter', { connection });

export function createWorker(name: string, processor: any, opts?: { concurrency?: number }) {
  return new Worker(name, processor, {
    connection,
    concurrency: opts?.concurrency ?? 5,
    lockDuration: 900000,
    stalledInterval: 900000,
    maxStalledCount: 100, // effectively disable stalled job removal
    defaultJobOptions: {
      attempts: 3,
      backoff: {
        type: 'exponential',
        delay: 2000,
      },
      removeOnComplete: { count: 1000 },
      removeOnFail: false,
    },
  });
}
