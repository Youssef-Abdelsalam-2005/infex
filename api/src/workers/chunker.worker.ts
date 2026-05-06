import { Job } from 'bullmq';
import { queues } from '../lib/queue';
import { chunkText, StrategyType } from '../services/chunker';
import { db } from '../db';
import { chunks } from '../db/schema';

export default async function chunkerWorker(job: Job) {
  console.log(`[Chunker] Processing job ${job.id}`);
  const { documentId, text, strategy } = job.data;
  
  try {
    const chunkResults = await chunkText(text, strategy as StrategyType);
    
    // Store chunks in DB
    const chunkRecords = await db.insert(chunks).values(
      chunkResults.map(chunk => ({
        documentId,
        chunkIndex: chunk.index,
        content: chunk.content,
        startChar: chunk.startChar,
        endChar: chunk.endChar,
      }))
    ).returning();
    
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
