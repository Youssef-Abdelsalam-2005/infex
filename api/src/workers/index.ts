import { createWorker } from '../lib/queue';
import parserProcessor from './parser.worker';
import preprocessorProcessor from './preprocessor.worker';
import chunkerProcessor from './chunker.worker';
import contextEnricherProcessor from './context-enricher.worker';
import embedderProcessor from './embedder.worker';

export function startWorkers() {
  console.log('Starting workers...');

  createWorker('parser', parserProcessor);
  createWorker('preprocessor', preprocessorProcessor);
  createWorker('chunker', chunkerProcessor);
  createWorker('context-enricher', contextEnricherProcessor);
  createWorker('embedder', embedderProcessor);

  console.log('Workers started.');
}
