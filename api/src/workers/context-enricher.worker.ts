import { Job } from 'bullmq';
import { queues } from '../lib/queue';
import { generateText } from '../services/llm/openrouter';
import { db } from '../db';
import { documents, chunks } from '../db/schema';
import { eq } from 'drizzle-orm';

interface ContextEnricherJobData {
  documentId: string;
  chunkId: string;
  content: string;
  index: number;
  totalChunks: number;
  prevContent?: string;
  nextContent?: string;
  sectionPath?: string;
  contentType?: string;
}

export interface EnrichedChunk {
  chunkId: string;
  documentId: string;
  content: string;
  contextualizedText: string;
  generatedQuestion: string;
  sectionPath?: string;
  contentType?: string;
  pageNumber?: number;
}

export default async function contextEnricherWorker(job: Job) {
  console.log(`[ContextEnricher] Processing job ${job.id}`);
  const {
    documentId,
    chunkId,
    content,
    index,
    totalChunks,
    prevContent,
    nextContent,
    sectionPath,
    contentType,
  } = job.data as ContextEnricherJobData;

  try {
    const [document] = await db
      .select()
      .from(documents)
      .where(eq(documents.id, documentId))
      .limit(1);

    const documentName = document?.filename || 'Unknown Document';

    const surroundingContext = [];
    if (prevContent) surroundingContext.push(`Previous: ${prevContent.slice(-150)}`);
    if (nextContent) surroundingContext.push(`Next: ${nextContent.slice(0, 150)}`);

    const generatedQuestion = await generateSingleQuestion(content, {
      documentName,
      sectionPath,
      contentType,
      surroundingContext: surroundingContext.join('\n'),
    });

    const contextualizedParts = [];
    if (sectionPath) contextualizedParts.push(`[Section: ${sectionPath}]`);
    if (prevContent) contextualizedParts.push(`[Context: ${prevContent.slice(-100)}]`);
    contextualizedParts.push(content);

    const contextualizedText = contextualizedParts.join('\n');

    await queues.embedder.add('embed', {
      documentId,
      chunkId,
      content,
      questions: [generatedQuestion],
    });

    console.log(`[ContextEnricher] Enriched chunk ${chunkId}: "${generatedQuestion.substring(0, 60)}..."`);

    return {
      status: 'enriched',
      chunkId,
      hasQuestion: !!generatedQuestion,
    };
  } catch (error) {
    console.error(`[ContextEnricher] Error processing job ${job.id}:`, error);

    await queues.embedder.add('embed', {
      documentId,
      chunkId,
      content,
      questions: [`Content from document`],
    });

    return { status: 'enriched-with-fallback', chunkId };
  }
}

async function generateSingleQuestion(
  content: string,
  context: {
    documentName: string;
    sectionPath?: string;
    contentType?: string;
    surroundingContext?: string;
  }
): Promise<string> {
  const prompt = `Generate a search question for this text. The question should be specific and include key details like section numbers, dates, or requirements.

Text: ${content.substring(0, 800)}

Return your response as JSON in this format: {"question": "your question here"}`;

  const question = await generateText(prompt, { maxTokens: 150 });
  const cleaned = question.trim().replace(/^["']|["']$/g, '');
  
  if (cleaned.length > 150) {
    const firstQuestion = cleaned.match(/[^.?]*\?/);
    if (firstQuestion) {
      return firstQuestion[0].trim();
    }
  }
  
  return cleaned;
}
