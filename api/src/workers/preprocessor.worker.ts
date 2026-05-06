import { Job } from 'bullmq';
import { queues } from '../lib/queue';
import { preprocessor, PreprocessedDocument } from '../services/preprocessor';

interface PreprocessorJobData {
  documentId: string;
  text: string;
  pages?: string[];
  metadata?: {
    title?: string;
    author?: string;
    subject?: string;
    keywords?: string;
  };
  pageCount?: number;
  chunkingStrategy?: string;
}

export default async function preprocessorWorker(job: Job) {
  console.log(`[Preprocessor] Processing job ${job.id}`);
  const { documentId, text, pages, metadata, pageCount, chunkingStrategy } = job.data as PreprocessorJobData;

  try {
    const preprocessed = preprocessor.preprocess(text, pages);

    console.log(`[Preprocessor] Document ${documentId}:`, {
      segments: preprocessed.segments.length,
      headings: preprocessed.headings.length,
      hasCode: preprocessed.hasCode,
      hasTables: preprocessed.hasTables,
      estimatedTokens: preprocessed.estimatedTokens,
    });

    await queues.chunker.add('chunk', {
      documentId,
      text,
      preprocessed,
      metadata,
      pageCount,
      strategy: chunkingStrategy || 'recursive',
    });

    return {
      status: 'preprocessed',
      documentId,
      segments: preprocessed.segments.length,
      headings: preprocessed.headings.length,
    };
  } catch (error) {
    console.error(`[Preprocessor] Error processing job ${job.id}:`, error);
    throw error;
  }
}

export type { PreprocessedDocument };
