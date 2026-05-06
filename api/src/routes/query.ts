import { Hono } from 'hono';
import { z } from 'zod';
import { validateBody } from '../middleware/validate';
import { getEmbedding } from '../services/embedding';
import { searchVectors, hybridSearch } from '../services/vector/qdrant';
import { rerank, RerankCandidate } from '../services/reranker';
import { env } from '../lib/config';
import { db } from '../db';
import { chunks, documents, generatedQuestions, collections } from '../db/schema';
import { eq, inArray } from 'drizzle-orm';
import { getCache, setCache, getQueryCacheKey } from '../lib/cache';
import type { AppEnv } from '../lib/types';

const query = new Hono<AppEnv>();

const querySchema = z.object({
  query: z.string().min(1).max(10000),
  collection: z.string().optional(),
  filters: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
  top_k: z.number().int().min(1).max(100).default(5),
});

query.post('/', validateBody(querySchema), async (c) => {
  try {
    const { query: queryText, collection, filters, top_k } = c.get('validatedBody') as z.infer<typeof querySchema>;

    // Check cache first
    const cacheKey = getQueryCacheKey(queryText, collection, filters);
    const cachedResult = await getCache<any>(cacheKey);
    if (cachedResult) {
      return c.json(cachedResult);
    }

    // Embed the query
    const queryVector = await getEmbedding(queryText);

    // Build Qdrant filter
    const qdrantFilter: Record<string, any> = {};
    if (collection) {
      // Get collection ID from name (collection param could be ID or name)
      const { collections } = await import('../db/schema');
      const [collectionRecord] = await db.select().from(collections)
        .where(eq(collections.name, collection))
        .limit(1);
      if (collectionRecord) {
        qdrantFilter.collection_id = collectionRecord.id;
      } else {
        // Try as UUID if name lookup fails
        qdrantFilter.collection_id = collection;
      }
    }
    
    // Merge user-provided filters
    if (filters) {
      Object.assign(qdrantFilter, filters);
    }

    // Use hybrid search (combines vector + keyword search)
    const searchLimit = env.ENABLE_RERANKING ? Math.max(top_k * 4, 20) : top_k;
    const searchResults = await hybridSearch(
      queryVector,
      queryText,
      Object.keys(qdrantFilter).length > 0 ? qdrantFilter : undefined,
      searchLimit
    );

    // Extract chunk IDs from results
    const chunkIds = searchResults
      .map((result: any) => result.payload?.chunk_id)
      .filter((id): id is string => Boolean(id));
    
    if (chunkIds.length === 0) {
      const emptyResponse = { results: [] };
      // Cache empty results too (shorter TTL for empty results)
      await setCache(cacheKey, emptyResponse, 60); // 1 minute for empty results
      return c.json(emptyResponse);
    }

    // Fetch chunks and questions from DB
    const chunkRecords = await db.select({
      chunk: chunks,
      question: generatedQuestions,
    })
      .from(chunks)
      .innerJoin(generatedQuestions, eq(generatedQuestions.chunkId, chunks.id))
      .where(inArray(chunks.id, chunkIds));

    // Fetch documents
    const documentIds = [...new Set(chunkRecords.map(r => r.chunk.documentId).filter((id): id is string => Boolean(id)))];
    const documentRecords = documentIds.length > 0 
      ? await db.select().from(documents).where(inArray(documents.id, documentIds))
      : [];

    const docMap = new Map(documentRecords.map(d => [d.id, d]));

    // Build candidates for re-ranking
    let candidates: RerankCandidate[] = searchResults
      .map((result: any): RerankCandidate | null => {
        if (!result.payload) return null;
        const chunkId = result.payload.chunk_id;
        const chunkRecord = chunkRecords.find(r => r.chunk.id === chunkId);
      
        if (!chunkRecord) return null;

        return {
          chunkId: chunkRecord.chunk.id,
          content: chunkRecord.chunk.content,
          question: chunkRecord.question.question,
          score: result.score || 0,
          metadata: result.payload.metadata || {},
        };
      })
      .filter((c): c is RerankCandidate => c !== null);

    // Re-rank if enabled
    if (env.ENABLE_RERANKING && candidates.length > top_k) {
      candidates = await rerank(queryText, candidates, top_k);
    } else {
      // Just take top K
      candidates = candidates.slice(0, top_k);
    }

    // Build final results
    const results = candidates.map((candidate) => {
      const chunkRecord = chunkRecords.find(r => r.chunk.id === candidate.chunkId);
      if (!chunkRecord) return null;

      const document = docMap.get(chunkRecord.chunk.documentId || '');
      
      return {
        chunk: {
          id: chunkRecord.chunk.id,
          content: chunkRecord.chunk.content,
          index: chunkRecord.chunk.chunkIndex,
          content_type: chunkRecord.chunk.contentType || 'text',
          page_number: chunkRecord.chunk.pageNumber || null,
        },
        question: candidate.question,
        document: document ? {
          id: document.id,
          filename: document.filename,
          metadata: document.metadata,
        } : null,
        score: candidate.score,
        metadata: candidate.metadata || {},
      };
    }).filter(Boolean);

    const response = { results };

    // Cache the result for 10 minutes (600 seconds)
    await setCache(cacheKey, response, 600);

    return c.json(response);
  } catch (error: any) {
    console.error('Query error:', error);
    return c.json({ error: error.message || 'Internal server error' }, 500);
  }
});

// SSE streaming endpoint for real-time results (voice agent friendly)
query.post('/stream', validateBody(querySchema), async (c) => {
  const { query: queryText, collection, filters, top_k } = c.get('validatedBody') as z.infer<typeof querySchema>;

  const stream = new ReadableStream({
    async start(controller) {
      try {
        // Send initial status
        controller.enqueue(`data: ${JSON.stringify({ status: 'embedding' })}\n\n`);

        // Embed the query
        const queryVector = await getEmbedding(queryText);

        controller.enqueue(`data: ${JSON.stringify({ status: 'searching' })}\n\n`);

        // Build Qdrant filter (same as regular query)
        const qdrantFilter: Record<string, any> = {};
        if (collection) {
          const { collections } = await import('../db/schema');
          const [collectionRecord] = await db.select().from(collections)
            .where(eq(collections.name, collection))
            .limit(1);
          if (collectionRecord) {
            qdrantFilter.collection_id = collectionRecord.id;
          } else {
            qdrantFilter.collection_id = collection;
          }
        }
        if (filters) {
          Object.assign(qdrantFilter, filters);
        }

        // Search Qdrant
        const searchResults = await searchVectors(queryVector, Object.keys(qdrantFilter).length > 0 ? qdrantFilter : undefined, top_k);

        // Stream results as they're fetched
        for (const result of searchResults) {
          if (!result.payload) continue;
          const chunkId = result.payload.chunk_id as string;
          const [chunkRecord] = await db.select({
            chunk: chunks,
            question: generatedQuestions,
          })
            .from(chunks)
            .innerJoin(generatedQuestions, eq(generatedQuestions.chunkId, chunks.id))
            .where(eq(chunks.id, chunkId))
            .limit(1);

          if (chunkRecord) {
            const [document] = await db.select().from(documents).where(eq(documents.id, chunkRecord.chunk.documentId || '')).limit(1);
            
            controller.enqueue(`data: ${JSON.stringify({
              result: {
                chunk: {
                  id: chunkRecord.chunk.id,
                  content: chunkRecord.chunk.content,
                  index: chunkRecord.chunk.chunkIndex,
                  content_type: chunkRecord.chunk.contentType || 'text',
                  page_number: chunkRecord.chunk.pageNumber || null,
                },
                question: chunkRecord.question.question,
                document: document ? {
                  id: document.id,
                  filename: document.filename,
                  metadata: document.metadata,
                } : null,
                score: result.score,
                metadata: result.payload.metadata || {},
              }
            })}\n\n`);
          }
        }

        controller.enqueue(`data: ${JSON.stringify({ status: 'complete' })}\n\n`);
        controller.close();
      } catch (error: any) {
        controller.enqueue(`data: ${JSON.stringify({ error: error.message })}\n\n`);
        controller.close();
      }
    }
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    },
  });
});

export default query;

