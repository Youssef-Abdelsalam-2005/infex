import IORedis from 'ioredis';
import { env } from './config';
import { createHash } from 'crypto';

// Use a separate Redis connection for caching to avoid conflicts with BullMQ
const cacheClient = new IORedis(env.REDIS_URL, {
  maxRetriesPerRequest: null,
  db: 1, // Use DB 1 for cache, DB 0 is used by BullMQ
});

cacheClient.on('error', (err) => {
  console.error('Redis cache client error:', err);
});

/**
 * Generate a cache key from a hash of the input
 */
function generateCacheKey(prefix: string, ...parts: (string | object)[]): string {
  const combined = parts.map(p => typeof p === 'object' ? JSON.stringify(p) : p).join(':');
  const hash = createHash('sha256').update(combined).digest('hex').substring(0, 16);
  return `${prefix}:${hash}`;
}

/**
 * Get a value from cache
 */
export async function getCache<T>(key: string): Promise<T | null> {
  try {
    const value = await cacheClient.get(key);
    if (!value) return null;
    return JSON.parse(value) as T;
  } catch (error) {
    console.error(`Cache get error for key ${key}:`, error);
    return null;
  }
}

/**
 * Set a value in cache with TTL (in seconds)
 */
export async function setCache<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
  try {
    await cacheClient.setex(key, ttlSeconds, JSON.stringify(value));
  } catch (error) {
    console.error(`Cache set error for key ${key}:`, error);
  }
}

/**
 * Delete a cache key
 */
export async function deleteCache(key: string): Promise<void> {
  try {
    await cacheClient.del(key);
  } catch (error) {
    console.error(`Cache delete error for key ${key}:`, error);
  }
}

/**
 * Delete all cache keys matching a pattern
 */
export async function deleteCachePattern(pattern: string): Promise<void> {
  try {
    const keys = await cacheClient.keys(pattern);
    if (keys.length > 0) {
      await cacheClient.del(...keys);
    }
  } catch (error) {
    console.error(`Cache delete pattern error for ${pattern}:`, error);
  }
}

/**
 * Generate a query cache key
 */
export function getQueryCacheKey(query: string, collection?: string, filters?: Record<string, any>): string {
  return generateCacheKey('query', query, collection || '', filters || {});
}

/**
 * Generate an embedding cache key
 */
export function getEmbeddingCacheKey(text: string): string {
  return generateCacheKey('embed', text);
}

/**
 * Invalidate all query caches for a collection
 */
export async function invalidateCollectionCache(collectionId: string): Promise<void> {
  // Note: This is a best-effort invalidation
  // Since we hash the keys, we can't directly match by collection
  // In production, you might want to maintain a set of cache keys per collection
  console.log(`Cache invalidation requested for collection ${collectionId}`);
}

