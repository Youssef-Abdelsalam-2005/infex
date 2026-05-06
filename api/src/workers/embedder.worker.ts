import { Job } from 'bullmq';
import { getEmbeddings } from '../services/embedding';
import { upsertPoints } from '../services/vector/qdrant';
import { textToSparseVector } from '../services/bm25';
import { db } from '../db';
import { generatedQuestions, documents, chunks } from '../db/schema';
import { eq } from 'drizzle-orm';
import { randomUUID } from 'crypto';

export default async function embedderWorker(job: Job) {
  console.log(`[Embedder] Processing job ${job.id}`);
  const { documentId, chunkId, questions, content } = job.data;
  
  try {
    if (!questions || questions.length === 0) {
      console.warn(`[Embedder] No questions to embed for chunk ${chunkId}`);
      return { status: 'skipped', reason: 'no_questions' };
    }

    let validQuestions = questions.filter((q: string) => q && q.length >= 4);
    if (validQuestions.length === 0) {
      // Fall back to embedding the chunk content directly
      console.warn(`[Embedder] Questions too short for chunk ${chunkId}, using content as fallback`);
      validQuestions = [content.slice(0, 500)];
    }

    // Get chunk and document info for metadata
    const [chunk] = await db.select().from(chunks).where(eq(chunks.id, chunkId)).limit(1);
    if (!chunk) {
      throw new Error(`Chunk ${chunkId} not found`);
    }

    const [document] = await db.select().from(documents).where(eq(documents.id, documentId)).limit(1);
    if (!document) {
      throw new Error(`Document ${documentId} not found`);
    }

    // Embed all valid questions
    const embeddings = await getEmbeddings(validQuestions);

    // Prepare points for Qdrant (dense + sparse vectors)
    const points = validQuestions.map((question: string, idx: number) => {
      const pointId = randomUUID();
      return {
        id: pointId,
        vector: embeddings[idx],
        sparseVector: textToSparseVector(question),
        payload: {
          question,
          chunk_id: chunkId,
          document_id: documentId,
          collection_id: document.collectionId || null,
          metadata: document.metadata || {},
        },
      };
    });

    // Upsert to Qdrant
    await upsertPoints(points);

    // Store questions in DB
    await db.insert(generatedQuestions).values(
      validQuestions.map((question: string, idx: number) => ({
        chunkId,
        question,
        qdrantPointId: points[idx].id,
      }))
    );

    // Check if all chunks for this document are processed
    const allChunks = await db.select().from(chunks).where(eq(chunks.documentId, documentId));
    const allQuestions = await db.select().from(generatedQuestions)
      .innerJoin(chunks, eq(chunks.id, generatedQuestions.chunkId))
      .where(eq(chunks.documentId, documentId));

    // If all chunks have questions, mark document as completed
    if (allChunks.length > 0 && allQuestions.length >= allChunks.length) {
      await db.update(documents)
        .set({ status: 'completed', updatedAt: new Date() })
        .where(eq(documents.id, documentId));
    } else {
      // Update status to processing if not already
      await db.update(documents)
        .set({ status: 'processing', updatedAt: new Date() })
        .where(eq(documents.id, documentId));
    }

    return { status: 'completed', questionsEmbedded: questions.length };
  } catch (error) {
    console.error(`[Embedder] Error processing job ${job.id}:`, error);
    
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
