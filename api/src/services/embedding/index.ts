import { embedWithOllama } from './providers/ollama';
import { embedWithOpenAI } from './providers/openai';
import { env } from '../../lib/config';
import { getCache, setCache, getEmbeddingCacheKey } from '../../lib/cache';

const EMBEDDING_CACHE_TTL = 24 * 60 * 60; // 24 hours in seconds

export async function getEmbeddings(texts: string[]): Promise<number[][]> {
  const provider = env.EMBEDDING_PROVIDER.toLowerCase();
  
  // Check cache for each text
  const results: number[][] = [];
  const textsToEmbed: { text: string; index: number }[] = [];
  
  for (let i = 0; i < texts.length; i++) {
    const text = texts[i];
    const cacheKey = getEmbeddingCacheKey(text);
    const cached = await getCache<number[]>(cacheKey);
    
    if (cached) {
      results[i] = cached;
    } else {
      textsToEmbed.push({ text, index: i });
    }
  }
  
  // If all were cached, return early
  if (textsToEmbed.length === 0) {
    return results;
  }
  
  // Embed uncached texts
  const textsToProcess = textsToEmbed.map(t => t.text);
  let newEmbeddings: number[][];
  
  if (provider === 'openai') {
    newEmbeddings = await embedWithOpenAI(textsToProcess);
  } else {
    // Default to Ollama
    newEmbeddings = await embedWithOllama(textsToProcess);
  }
  
  // Store in cache and populate results
  for (let i = 0; i < textsToEmbed.length; i++) {
    const { text, index } = textsToEmbed[i];
    const embedding = newEmbeddings[i];
    const cacheKey = getEmbeddingCacheKey(text);
    
    // Cache the embedding
    await setCache(cacheKey, embedding, EMBEDDING_CACHE_TTL);
    
    // Store in results at original index
    results[index] = embedding;
  }
  
  return results;
}

export async function getEmbedding(text: string): Promise<number[]> {
  const embeddings = await getEmbeddings([text]);
  return embeddings[0];
}
