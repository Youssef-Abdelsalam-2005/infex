import { Hono } from 'hono';
import { db } from '../db';
import { documents } from '../db/schema';
import { queues } from '../lib/queue';
import { eq } from 'drizzle-orm';
import type { AppEnv } from '../lib/types';

const jobs = new Hono<AppEnv>();

jobs.get('/:job_id', async (c) => {
  const jobId = c.req.param('job_id');
  
  try {
    // Get document status from DB
    const [document] = await db.select().from(documents).where(eq(documents.id, jobId)).limit(1);
    
    if (!document) {
      return c.json({ error: 'Job not found' }, 404);
    }

    // Get job progress from queue (if available)
    let progress = 0;
    let stage = 'pending';
    
    // Try to get job state from parser queue
    try {
      const job = await queues.parser.getJob(jobId);
      if (job) {
        const state = await job.getState();
        stage = state;
      }
    } catch (e) {
      // Job might not exist in queue anymore
    }

    // Calculate progress based on document status
    if (document.status === 'completed') {
      progress = 100;
      stage = 'completed';
    } else if (document.status === 'processing') {
      progress = 50;
      stage = 'processing';
    } else if (document.status === 'failed') {
      progress = 0;
      stage = 'failed';
    }

    return c.json({
      job_id: jobId,
      status: document.status,
      progress,
      stage,
      filename: document.filename,
      created_at: document.createdAt,
      updated_at: document.updatedAt,
    });
  } catch (error: any) {
    console.error('Job status error:', error);
    return c.json({ error: error.message || 'Internal server error' }, 500);
  }
});

export default jobs;

