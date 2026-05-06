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

  console.log(`[Preprocessor] Input: text=${text ? text.length + ' chars' : 'undefined'}, pages=${pages ? pages.length + ' (valid: ' + pages.filter(p => typeof p === 'string' && p.length > 0).length + ')' : 'undefined'}`);

  try {
    const preprocessed = preprocessor.preprocess(text, pages);

    console.log(`[Preprocessor] Document ${documentId}:`, {
      segments: preprocessed.segments.length,
      headings: preprocessed.headings.length,
      hasCode: preprocessed.hasCode,
      hasTables: preprocessed.hasTables,
      estimatedTokens: preprocessed.estimatedTokens,
    });

    // Reconstruct text from segments if original text is undefined (PDF with only pages)
    const fullText = text || preprocessed.segments.map((s: any) => s.text).join('\n\n');

    await queues.chunker.add('chunk', {
      documentId,
      text: fullText,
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
