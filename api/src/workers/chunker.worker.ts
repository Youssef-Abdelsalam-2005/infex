import { Job } from 'bullmq';
import { queues } from '../lib/queue';
import { chunkText, StrategyType } from '../services/chunker';
import { db } from '../db';
import { chunks } from '../db/schema';

export default async function chunkerWorker(job: Job) {
  console.log(`[Chunker] Processing job ${job.id}`);
  const { documentId, text, preprocessed, strategy } = job.data;

  try {
    // Use preprocessor segments directly — they respect sentence boundaries
    // Fall back to recursive chunking only if no segments available
    let chunkValues: Array<{ documentId: string; chunkIndex: number; content: string; contentType: 'text'; pageNumber: number | null; startChar: number | null; endChar: number | null }>;

    if (preprocessed?.segments?.length > 0) {
      console.log(`[Chunker] Using ${preprocessed.segments.length} preprocessor segments for document ${documentId}`);
      chunkValues = preprocessed.segments
        .filter((seg: any) => seg.text && seg.text.trim().length > 0)
        .map((seg: any, idx: number) => ({
          documentId,
          chunkIndex: idx,
          content: seg.text,
          contentType: 'text' as const,
          pageNumber: seg.pageNumber || null,
          startChar: null,
          endChar: null,
        }));
    } else {
      if (!text || text.trim().length === 0) {
        console.warn(`[Chunker] No text to chunk for document ${documentId}, skipping`);
        return { status: 'skipped', reason: 'no_text' };
      }

      const chunkResults = await chunkText(text, strategy as StrategyType);

      if (chunkResults.length === 0) {
        console.warn(`[Chunker] No chunks produced for document ${documentId}, skipping`);
        return { status: 'skipped', reason: 'no_chunks' };
      }

      function getPageNumber(startChar: number): number {
        const textBefore = text.substring(0, startChar);
        return textBefore.split('---PAGE BREAK---').length;
      }

      chunkValues = chunkResults.map(chunk => ({
        documentId,
        chunkIndex: chunk.index,
        content: chunk.content,
        contentType: 'text' as const,
        pageNumber: chunk.startChar != null ? getPageNumber(chunk.startChar) : null,
        startChar: chunk.startChar,
        endChar: chunk.endChar,
      }));
    }

    if (chunkValues.length === 0) {
      console.warn(`[Chunker] No chunks produced for document ${documentId}, skipping`);
      return { status: 'skipped', reason: 'no_chunks' };
    }

    // Store chunks in DB
    const chunkRecords = await db.insert(chunks).values(chunkValues).returning();
    
    for (const chunkRecord of chunkRecords) {
      await queues.contextEnricher.add('enrich', {
        documentId,
        chunkId: chunkRecord.id,
        content: chunkRecord.content,
        index: chunkRecord.chunkIndex,
        totalChunks: chunkRecords.length,
      });
    }
    
    return { status: 'chunked', chunkCount: chunkRecords.length };
  } catch (error) {
    console.error(`[Chunker] Error processing job ${job.id}:`, error);
    throw error;
  }
}
