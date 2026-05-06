import { QdrantClient } from '@qdrant/js-client-rest';
import { env } from '../../lib/config';
import { textToSparseVector } from '../bm25';

let client: QdrantClient;

function getClient() {
  if (!client) {
    client = new QdrantClient({
      url: env.QDRANT_URL,
    });
  }
  return client;
}

export const COLLECTION_NAME = 'questions';

export async function ensureCollection() {
  const qdrant = getClient();
  const result = await qdrant.getCollections();
  const exists = result.collections.some(c => c.name === COLLECTION_NAME);

  if (!exists) {
    await qdrant.createCollection(COLLECTION_NAME, {
      vectors: {
        dense: {
          size: 768, // nomic-embed-text size
          distance: 'Cosine',
        },
      },
      sparse_vectors: {
        sparse: {
          modifier: 'idf', // Enable IDF weighting for BM25-like scoring
        },
      },
    });

    // Create payload indexes
    await qdrant.createPayloadIndex(COLLECTION_NAME, {
      field_name: 'collection_id',
      field_schema: 'keyword',
    });
    
    await qdrant.createPayloadIndex(COLLECTION_NAME, {
      field_name: 'document_id',
      field_schema: 'keyword',
    });
    
    // Index question text for keyword search (kept for filtering)
    await qdrant.createPayloadIndex(COLLECTION_NAME, {
      field_name: 'question',
      field_schema: 'text',
    });
  }
}

export interface VectorPoint {
  id: string;
  vector: number[];
  sparseVector: { indices: number[]; values: number[] };
  payload: Record<string, any>;
}

export async function upsertPoints(points: VectorPoint[]) {
  const qdrant = getClient();
  await ensureCollection(); // Ensure exists before upserting
  
  await qdrant.upsert(COLLECTION_NAME, {
    wait: true,
    points: points.map(p => ({
      id: p.id,
      vector: {
        dense: p.vector,
        sparse: p.sparseVector,
      },
      payload: p.payload,
    })),
  });
}

export async function searchVectors(vector: number[], filter?: Record<string, any>, limit: number = 5) {
  const qdrant = getClient();
  
  // Construct filter
  let qdrantFilter: any = undefined;
  if (filter) {
    const conditions = Object.entries(filter).map(([key, value]) => ({
      key,
      match: { value },
    }));
    
    if (conditions.length > 0) {
      qdrantFilter = {
        must: conditions,
      };
    }
  }

  const results = await qdrant.query(COLLECTION_NAME, {
    query: vector,
    using: 'dense',
    filter: qdrantFilter,
    limit,
    with_payload: true,
  });

  return results.points;
}

/**
 * Hybrid search combining dense vector search with sparse keyword search.
 * Uses Qdrant's native Query API with prefetch and RRF fusion.
 *
 * Two prefetch legs:
 *   1. Dense vector search (nomic-embed-text cosine similarity)
 *   2. Sparse vector search (BM25 term frequencies with IDF modifier)
 *
 * Qdrant fuses the results server-side using Reciprocal Rank Fusion.
 */
export async function hybridSearch(
  vector: number[],
  queryText: string,
  filter?: Record<string, any>,
  limit: number = 5
) {
  const qdrant = getClient();

  // Build the base Qdrant filter from the caller's filters (collection_id, etc.)
  let qdrantFilter: any = undefined;
  if (filter) {
    const conditions = Object.entries(filter).map(([key, value]) => ({
      key,
      match: { value },
    }));
    if (conditions.length > 0) {
      qdrantFilter = { must: conditions };
    }
  }

  // Build sparse vector from query text
  const sparseQuery = textToSparseVector(queryText);
  const prefetchLimit = Math.max(limit * 4, 40);

  const results = await qdrant.query(COLLECTION_NAME, {
    prefetch: [
      {
        query: vector,
        using: 'dense',
        limit: prefetchLimit,
        filter: qdrantFilter,
      },
      {
        query: sparseQuery,
        using: 'sparse',
        limit: prefetchLimit,
        filter: qdrantFilter,
      },
    ],
    query: { fusion: 'rrf' },
    limit,
    with_payload: true,
  });

  return results.points;
}
