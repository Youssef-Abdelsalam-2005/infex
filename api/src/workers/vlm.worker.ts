import { Job } from 'bullmq';
import { db } from '../db';
import { chunks } from '../db/schema';
import { describePageImage } from '../services/vlm';
import { queues } from '../lib/queue';

interface VlmJobData {
  documentId: string;
  pageNumber: number;
  imageBase64: string;
}

export default async function vlmWorker(job: Job<VlmJobData>) {
  const { documentId, pageNumber, imageBase64 } = job.data;

  console.log(`[VLM] Describing page ${pageNumber} for document ${documentId}`);

  const description = await describePageImage(imageBase64, pageNumber);

  // Insert as a chunk with content_type 'image_description'
  const [inserted] = await db
    .insert(chunks)
    .values({
      documentId,
      chunkIndex: -1, // Supplementary chunk, not part of main text sequence
      content: description,
      contentType: 'image_description',
      pageNumber,
      metadata: { source: 'vlm', model: process.env.VLM_MODEL || 'google/gemini-2.0-flash-001' },
    })
    .returning({ id: chunks.id });

  // Enqueue for embedding so the description becomes searchable
  await queues.embedder.add('embed-vlm', {
    documentId,
    chunkId: inserted.id,
    content: description,
    questions: [],
  });

  return { status: 'described', chunkId: inserted.id, pageNumber };
}
