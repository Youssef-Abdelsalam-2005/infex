import { createWorker, dlq } from '../lib/queue';
import { logger } from '../lib/logger';
import parserProcessor from './parser.worker';
import preprocessorProcessor from './preprocessor.worker';
import chunkerProcessor from './chunker.worker';
import contextEnricherProcessor from './context-enricher.worker';
import embedderProcessor from './embedder.worker';
import vlmProcessor from './vlm.worker';

export function startWorkers() {
  logger.info('Starting workers...');

  const workers = [
    createWorker('parser', parserProcessor, { concurrency: 1 }),
    createWorker('preprocessor', preprocessorProcessor),
    createWorker('chunker', chunkerProcessor),
    createWorker('context-enricher', contextEnricherProcessor, { concurrency: 50 }),
    createWorker('embedder', embedderProcessor, { concurrency: 3 }),
    createWorker('vlm', vlmProcessor),
  ];

  for (const worker of workers) {
    worker.on('failed', async (job, err) => {
      if (job && job.attemptsMade >= (job.opts.attempts || 3)) {
        logger.error({
          worker: worker.name,
          jobId: job.id,
          data: job.data,
          error: err.message,
          attempts: job.attemptsMade,
        }, 'Job moved to DLQ after all retries exhausted');

        await dlq.add('failed-job', {
          originalQueue: worker.name,
          jobId: job.id,
          data: job.data,
          error: err.message,
          failedAt: new Date().toISOString(),
        });
      }
    });
  }

  logger.info('Workers started.');
}
