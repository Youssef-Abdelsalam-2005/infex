import { Job } from 'bullmq';
import { queues } from '../lib/queue';
import { parseFile } from '../services/parser';
import { db } from '../db';
import { documents } from '../db/schema';
import { eq } from 'drizzle-orm';

export default async function parserWorker(job: Job) {
  console.log(`[Parser] Processing job ${job.id}`);
  const { filePath, documentId, mimeType, chunkingStrategy } = job.data;
  
  try {
    // Update document status to processing
    await db.update(documents)
      .set({ status: 'processing', updatedAt: new Date() })
      .where(eq(documents.id, documentId));

    const parsed = await parseFile(filePath, mimeType);

    await queues.preprocessor.add('preprocess', {
      documentId,
      text: parsed.text,
      pages: parsed.pages,
      metadata: parsed.metadata,
      pageCount: parsed.pageCount,
      chunkingStrategy,
    });

    return { status: 'parsed', documentId };
  } catch (error) {
    console.error(`[Parser] Error processing job ${job.id}:`, error);
    
    // Mark document as failed
    try {
      await db.update(documents)
        .set({ status: 'failed', updatedAt: new Date() })
        .where(eq(documents.id, documentId));
    } catch (e) {
      console.error('Failed to update document status:', e);
    }
    
    throw error;
  }
}
