import { Hono } from 'hono';
import { z } from 'zod';
import { validateBody } from '../middleware/validate';
import { db } from '../db';
import { collections, documents } from '../db/schema';
import { eq, and } from 'drizzle-orm';
import type { AppEnv } from '../lib/types';

const collectionsRoute = new Hono<AppEnv>();

const createCollectionSchema = z.object({
  name: z.string().min(1).max(255),
  description: z.string().max(1000).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

collectionsRoute.post('/', validateBody(createCollectionSchema), async (c) => {
  try {
    const userId = c.get('user')!.id;
    const { name, description, metadata } = c.get('validatedBody') as z.infer<typeof createCollectionSchema>;

    const [collection] = await db.insert(collections).values({
      name,
      description,
      metadata: metadata || {},
      userId,
    }).returning();

    return c.json(collection, 201);
  } catch (error: any) {
    if (error.code === '23505') { // Unique violation
      return c.json({ error: 'Collection with this name already exists' }, 409);
    }
    console.error('Create collection error:', error);
    return c.json({ error: error.message || 'Internal server error' }, 500);
  }
});

collectionsRoute.get('/', async (c) => {
  try {
    const userId = c.get('user')!.id;
    const allCollections = await db.select().from(collections)
      .where(eq(collections.userId, userId));
    return c.json({ collections: allCollections });
  } catch (error: any) {
    console.error('List collections error:', error);
    return c.json({ error: error.message || 'Internal server error' }, 500);
  }
});

collectionsRoute.get('/:id', async (c) => {
  try {
    const userId = c.get('user')!.id;
    const id = c.req.param('id');
    const [collection] = await db.select().from(collections)
      .where(and(eq(collections.id, id), eq(collections.userId, userId)))
      .limit(1);
    
    if (!collection) {
      return c.json({ error: 'Collection not found' }, 404);
    }

    // Get document count
    const docCount = await db.select().from(documents).where(eq(documents.collectionId, id));
    
    return c.json({
      ...collection,
      document_count: docCount.length,
    });
  } catch (error: any) {
    console.error('Get collection error:', error);
    return c.json({ error: error.message || 'Internal server error' }, 500);
  }
});

collectionsRoute.patch('/:id', async (c) => {
  try {
    const userId = c.get('user')!.id;
    const id = c.req.param('id');
    const body = await c.req.json();
    const { name, description, metadata } = body;
    
    // Check if collection exists and belongs to user
    const [existing] = await db.select().from(collections)
      .where(and(eq(collections.id, id), eq(collections.userId, userId)))
      .limit(1);
    if (!existing) {
      return c.json({ error: 'Collection not found' }, 404);
    }

    // Build update object
    const updates: any = {};
    if (name !== undefined) updates.name = name;
    if (description !== undefined) updates.description = description;
    if (metadata !== undefined) updates.metadata = metadata;

    const [updated] = await db.update(collections)
      .set(updates)
      .where(eq(collections.id, id))
      .returning();
    
    return c.json(updated);
  } catch (error: any) {
    if (error.code === '23505') { // Unique violation
      return c.json({ error: 'Collection with this name already exists' }, 409);
    }
    console.error('Update collection error:', error);
    return c.json({ error: error.message || 'Internal server error' }, 500);
  }
});

collectionsRoute.get('/:id/documents', async (c) => {
  try {
    const userId = c.get('user')!.id;
    const id = c.req.param('id');
    
    // Check if collection exists and belongs to user
    const [collection] = await db.select().from(collections)
      .where(and(eq(collections.id, id), eq(collections.userId, userId)))
      .limit(1);
    if (!collection) {
      return c.json({ error: 'Collection not found' }, 404);
    }

    // Get all documents in this collection
    const docs = await db.select().from(documents).where(eq(documents.collectionId, id));
    
    return c.json({ documents: docs });
  } catch (error: any) {
    console.error('Get collection documents error:', error);
    return c.json({ error: error.message || 'Internal server error' }, 500);
  }
});

collectionsRoute.delete('/:id', async (c) => {
  try {
    const userId = c.get('user')!.id;
    const id = c.req.param('id');
    
    // Check if collection exists and belongs to user
    const [collection] = await db.select().from(collections)
      .where(and(eq(collections.id, id), eq(collections.userId, userId)))
      .limit(1);
    if (!collection) {
      return c.json({ error: 'Collection not found' }, 404);
    }

    // Delete collection (documents will cascade or need manual deletion)
    await db.delete(collections).where(eq(collections.id, id));
    
    return c.json({ message: 'Collection deleted' });
  } catch (error: any) {
    console.error('Delete collection error:', error);
    return c.json({ error: error.message || 'Internal server error' }, 500);
  }
});

export default collectionsRoute;

