import { Hono } from 'hono';
import { db } from '../db';
import { documents, chunks, generatedQuestions } from '../db/schema';
import { eq, and, inArray } from 'drizzle-orm';
import { unlink } from 'fs/promises';
import { join } from 'path';
import { QdrantClient } from '@qdrant/js-client-rest';
import { env } from '../lib/config';
import { COLLECTION_NAME } from '../services/vector/qdrant';
import { deleteCachePattern } from '../lib/cache';
import type { AppEnv } from '../lib/types';

const documentsRoute = new Hono<AppEnv>();

// Get all documents (with optional collection filter) — scoped to user
documentsRoute.get('/', async (c) => {
  try {
    const userId = c.get('user')!.id;
    const collectionId = c.req.query('collection_id');
    
    let docs;
    if (collectionId) {
      docs = await db.select().from(documents)
        .where(and(eq(documents.collectionId, collectionId), eq(documents.userId, userId)));
    } else {
      docs = await db.select().from(documents)
        .where(eq(documents.userId, userId));
    }
    
    return c.json({ documents: docs });
  } catch (error: any) {
    console.error('Get documents error:', error);
    return c.json({ error: error.message || 'Internal server error' }, 500);
  }
});

documentsRoute.patch('/:document_id', async (c) => {
  try {
    const userId = c.get('user')!.id;
    const documentId = c.req.param('document_id');
    const body = await c.req.json();
    const { metadata } = body;
    
    // Check if document exists and belongs to user
    const [existing] = await db.select().from(documents)
      .where(and(eq(documents.id, documentId), eq(documents.userId, userId)))
      .limit(1);
    if (!existing) {
      return c.json({ error: 'Document not found' }, 404);
    }

    // Update metadata
    const [updated] = await db.update(documents)
      .set({ 
        metadata: metadata !== undefined ? metadata : existing.metadata,
        updatedAt: new Date(),
      })
      .where(eq(documents.id, documentId))
      .returning();
    
    return c.json(updated);
  } catch (error: any) {
    console.error('Update document error:', error);
    return c.json({ error: error.message || 'Internal server error' }, 500);
  }
});

documentsRoute.delete('/:document_id', async (c) => {
  try {
    const userId = c.get('user')!.id;
    const documentId = c.req.param('document_id');
    
    // Get document — must belong to user
    const [document] = await db.select().from(documents)
      .where(and(eq(documents.id, documentId), eq(documents.userId, userId)))
      .limit(1);
    if (!document) {
      return c.json({ error: 'Document not found' }, 404);
    }

    // Get all chunks for this document
    const documentChunks = await db.select().from(chunks).where(eq(chunks.documentId, documentId));
    const chunkIds = documentChunks.map(c => c.id);

    // Get all question IDs (Qdrant point IDs) for these chunks
    const questions = chunkIds.length > 0
      ? await db.select().from(generatedQuestions).where(inArray(generatedQuestions.chunkId, chunkIds))
      : [];
    
    // Delete from Qdrant
    if (questions.length > 0) {
      const qdrant = new QdrantClient({ url: env.QDRANT_URL });
      const pointIds = questions.map(q => q.qdrantPointId);
      await qdrant.delete(COLLECTION_NAME, {
        wait: true,
        points: pointIds,
      });
    }

    // Delete from database (cascade will handle chunks and questions)
    await db.delete(documents).where(eq(documents.id, documentId));

    // Invalidate query cache for this collection (best effort)
    if (document.collectionId) {
      // Note: We can't perfectly invalidate due to hashed keys, but we try
      await deleteCachePattern('query:*');
    }

    // Delete file from disk if it exists
    const UPLOADS_DIR = process.env.UPLOADS_DIR || '/app/uploads';
    const filePath = join(UPLOADS_DIR, documentId);
    try {
      await unlink(filePath);
    } catch (e) {
      // File might not exist, ignore
    }

    return c.json({ message: 'Document deleted successfully' });
  } catch (error: any) {
    console.error('Delete document error:', error);
    return c.json({ error: error.message || 'Internal server error' }, 500);
  }
});

export default documentsRoute;

