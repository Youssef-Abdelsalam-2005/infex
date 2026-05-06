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
};

export const queueEvents = {
  parser: new QueueEvents('parser', { connection }),
  preprocessor: new QueueEvents('preprocessor', { connection }),
  chunker: new QueueEvents('chunker', { connection }),
  contextEnricher: new QueueEvents('context-enricher', { connection }),
  embedder: new QueueEvents('embedder', { connection }),
};

export function createWorker(name: string, processor: any) {
  return new Worker(name, processor, { 
    connection,
    concurrency: 5 
  });
}
