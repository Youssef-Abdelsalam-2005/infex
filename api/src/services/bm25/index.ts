/**
 * Simple BM25 tokenizer and term extractor for hybrid search.
 * This generates term frequencies for sparse vector representation.
 */

export function tokenize(text: string): string[] {
  // Simple tokenization: lowercase, split on non-word characters
  return text
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter(token => token.length > 2) // Filter out very short tokens
    .filter(token => !isStopWord(token));
}

function isStopWord(word: string): boolean {
  const stopWords = new Set([
    'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for',
    'of', 'with', 'by', 'from', 'as', 'is', 'was', 'are', 'were', 'been',
    'be', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would',
    'should', 'could', 'may', 'might', 'must', 'can', 'this', 'that',
    'these', 'those', 'i', 'you', 'he', 'she', 'it', 'we', 'they', 'what',
    'which', 'who', 'whom', 'whose', 'where', 'when', 'why', 'how', 'all',
    'each', 'every', 'both', 'few', 'more', 'most', 'other', 'some', 'such',
    'no', 'nor', 'not', 'only', 'own', 'same', 'so', 'than', 'too', 'very',
  ]);
  return stopWords.has(word);
}

export function extractTerms(text: string): Record<string, number> {
  const tokens = tokenize(text);
  const termFreq: Record<string, number> = {};
  
  for (const token of tokens) {
    termFreq[token] = (termFreq[token] || 0) + 1;
  }
  
  return termFreq;
}

/**
 * Convert text to a Qdrant-compatible sparse vector.
 * Uses a simple hash function to map tokens to integer indices,
 * with term frequency as the value.
 * Qdrant's IDF modifier (enabled on the sparse vector config) will
 * handle the inverse document frequency weighting at query time.
 */
export function textToSparseVector(text: string): { indices: number[]; values: number[] } {
  const termFreq = extractTerms(text);
  const indices: number[] = [];
  const values: number[] = [];

  for (const [term, freq] of Object.entries(termFreq)) {
    // Hash token to a stable integer index using FNV-1a
    const idx = fnv1aHash(term);
    indices.push(idx);
    values.push(freq);
  }

  return { indices, values };
}

/**
 * FNV-1a hash — produces a stable non-negative 32-bit integer for a string.
 * Used to map tokens to sparse vector indices deterministically.
 */
function fnv1aHash(str: string): number {
  let hash = 0x811c9dc5; // FNV offset basis
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = (hash * 0x01000193) >>> 0; // FNV prime, keep as uint32
  }
  return hash;
}

