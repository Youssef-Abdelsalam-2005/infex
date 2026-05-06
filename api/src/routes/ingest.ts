import { Hono } from 'hono';
import { db } from '../db';
import { documents, collections } from '../db/schema';
import { queues } from '../lib/queue';
import { eq } from 'drizzle-orm';
import { writeFile, mkdir } from 'fs/promises';
import { join } from 'path';
import { randomUUID } from 'crypto';
import { createHash } from 'crypto';
import { readFile } from 'fs/promises';
import { deleteCachePattern } from '../lib/cache';
import type { AppEnv } from '../lib/types';

const ingest = new Hono<AppEnv>();

// Ensure uploads directory exists
const UPLOADS_DIR = process.env.UPLOADS_DIR || '/app/uploads';

async function ensureUploadsDir() {
  try {
    await mkdir(UPLOADS_DIR, { recursive: true });
  } catch (error) {
    // Directory might already exist
  }
}

ingest.post('/', async (c) => {
  try {
    await ensureUploadsDir();
    const userId = c.get('user')!.id;
    
    const formData = await c.req.formData();
    const files = formData.getAll('files') as File[];
    const metadataJson = formData.get('metadata')?.toString();
    const chunkingStrategy = formData.get('chunking_strategy')?.toString() || 'recursive';
    const collectionName = formData.get('collection')?.toString();
    
    console.log('Ingest: Received collection name =', collectionName);
    
    if (!files || files.length === 0) {
      return c.json({ error: 'No files provided' }, 400);
    }

    let collectionId: string | null = null;
    if (collectionName) {
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      const isUuid = uuidRegex.test(collectionName);

      if (isUuid) {
        console.log('Ingest: Looking up collection by ID:', collectionName);
        const existing = await db.select().from(collections).where(eq(collections.id, collectionName)).limit(1);
        if (existing.length > 0) {
          collectionId = existing[0].id;
          console.log('Ingest: Found existing collection by ID:', collectionId);
        } else {
          return c.json({ error: 'Collection not found' }, 404);
        }
      } else {
        console.log('Ingest: Looking up collection by name:', collectionName);
        const existing = await db.select().from(collections).where(eq(collections.name, collectionName)).limit(1);
        if (existing.length > 0) {
          collectionId = existing[0].id;
          console.log('Ingest: Found existing collection:', collectionId);
        } else {
          const [newCollection] = await db.insert(collections).values({
            name: collectionName,
            userId,
          }).returning();
          collectionId = newCollection.id;
          console.log('Ingest: Created new collection:', collectionId);
        }
      }
    } else {
      console.log('Ingest: No collection name provided, uploading without collection');
    }

    // Parse metadata
    let metadata: Record<string, any> = {};
    if (metadataJson) {
      try {
        metadata = JSON.parse(metadataJson);
      } catch (e) {
        return c.json({ error: 'Invalid metadata JSON' }, 400);
      }
    }

    const jobIds: string[] = [];

    // Process each file
    for (const file of files) {
      const fileBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(fileBuffer);
      
      // Calculate file hash for deduplication
      const fileHash = createHash('sha256').update(buffer).digest('hex');
      
      // Check if document already exists
      const existing = await db.select().from(documents).where(eq(documents.fileHash, fileHash)).limit(1);
      if (existing.length > 0) {
        jobIds.push(existing[0].id);
        continue; // Skip duplicate
      }

      // Save file to disk
      const fileId = randomUUID();
      const filePath = join(UPLOADS_DIR, fileId);
      await writeFile(filePath, buffer);

      // Determine MIME type
      const mimeType = file.type || 'application/octet-stream';

      // Create document record
      const [document] = await db.insert(documents).values({
        id: fileId,
        filename: file.name,
        mimeType,
        fileSize: file.size,
        fileHash,
        collectionId,
        userId,
        metadata,
        status: 'pending',
      }).returning();

      // Enqueue parsing job
      const job = await queues.parser.add('parse', {
        filePath,
        documentId: document.id,
        mimeType,
        chunkingStrategy, // Pass chunking strategy to parser
      }, {
        jobId: document.id, // Use document ID as job ID for tracking
      });

      jobIds.push(document.id);
    }

    // Invalidate query cache when new documents are uploaded
    if (collectionId) {
      // Invalidate all query caches (best effort due to hashed keys)
      await deleteCachePattern('query:*');
    }

    return c.json({
      job_ids: jobIds,
      status: 'queued',
      message: `${jobIds.length} file(s) queued for processing`,
    });
  } catch (error: any) {
    console.error('Ingestion error:', error);
    return c.json({ error: error.message || 'Internal server error' }, 500);
  }
});

export default ingest;

