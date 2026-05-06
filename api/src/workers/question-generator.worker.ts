import { Job } from 'bullmq';
import { queues } from '../lib/queue';
import { generateHypotheticalQuestions } from '../services/llm/openrouter';
import { db } from '../db';
import { documents } from '../db/schema';
import { eq } from 'drizzle-orm';

export default async function questionGeneratorWorker(job: Job) {
  console.log(`[QuestionGen] Processing job ${job.id}`);
  const { documentId, chunkId, content, index, totalChunks } = job.data;
  
  try {
    // Fetch document to get filename for context
    const [document] = await db.select().from(documents).where(eq(documents.id, documentId)).limit(1);
    const documentName = document?.filename || 'Unknown Document';
    
    // Generate questions with context
    let questions = await generateHypotheticalQuestions(content, {
      documentName,
      chunkIndex: index || 0,
      totalChunks: totalChunks || 1,
      chunkContent: content,
    });
    
    // Fallback if no questions generated
    if (questions.length === 0) {
      console.warn(`[QuestionGen] No questions generated for chunk ${chunkId}, using content prefix`);
      questions = [`Content related to: ${content.substring(0, 50)}...`];
    }
    
    await queues.embedder.add('embed', {
      documentId,
      chunkId,
      questions,
      content
    });
    
    return { status: 'questions-generated', count: questions.length };
  } catch (error) {
    console.error(`[QuestionGen] Error processing job ${job.id}:`, error);
    throw error;
  }
}
