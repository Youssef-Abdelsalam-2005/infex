import { Chunk, ChunkingOptions } from '../types';
import { getEmbedding } from '../../embedding';

interface SentenceWithEmbedding {
  text: string;
  embedding: number[];
  startChar: number;
  endChar: number;
}

export class SemanticStrategy {
  async chunk(text: string, options?: ChunkingOptions): Promise<Chunk[]> {
    const targetChunkSize = options?.size || 512;
    const similarityThreshold = options?.similarityThreshold || 0.3;
    const minChunkSize = 100;
    const maxChunkSize = targetChunkSize * 2;

    const sentences = this.splitIntoSentences(text);

    if (sentences.length < 3) {
      return this.createSingleChunk(text, sentences);
    }

    const sentencesWithEmbeddings = await this.embedSentences(sentences);

    const breakpoints = this.findBreakpoints(
      sentencesWithEmbeddings,
      similarityThreshold,
      minChunkSize,
      maxChunkSize
    );

    return this.createChunksFromBreakpoints(sentencesWithEmbeddings, breakpoints);
  }

  private splitIntoSentences(text: string): Array<{ text: string; startChar: number; endChar: number }> {
    const sentences: Array<{ text: string; startChar: number; endChar: number }> = [];
    const sentenceRegex = /[^.!?]+[.!?]+\s*/g;
    let match;

    while ((match = sentenceRegex.exec(text)) !== null) {
      sentences.push({
        text: match[0].trim(),
        startChar: match.index,
        endChar: match.index + match[0].length,
      });
    }

    if (sentences.length === 0 && text.trim().length > 0) {
      sentences.push({
        text: text.trim(),
        startChar: 0,
        endChar: text.length,
      });
    }

    return sentences;
  }

  private async embedSentences(
    sentences: Array<{ text: string; startChar: number; endChar: number }>
  ): Promise<SentenceWithEmbedding[]> {
    const embeddings = await Promise.all(
      sentences.map(s => getEmbedding(s.text))
    );

    return sentences.map((s, i) => ({
      text: s.text,
      embedding: embeddings[i],
      startChar: s.startChar,
      endChar: s.endChar,
    }));
  }

  private findBreakpoints(
    sentences: SentenceWithEmbedding[],
    threshold: number,
    minSize: number,
    maxSize: number
  ): number[] {
    const breakpoints: number[] = [0];
    let currentChunkStart = 0;
    let currentChunkSize = 0;

    for (let i = 1; i < sentences.length; i++) {
      const prevSentence = sentences[i - 1];
      const currSentence = sentences[i];
      const similarity = this.cosineSimilarity(prevSentence.embedding, currSentence.embedding);

      currentChunkSize += currSentence.text.length;

      const isBelowThreshold = similarity < threshold;
      const exceedsMinSize = currentChunkSize >= minSize;
      const exceedsMaxSize = currentChunkSize >= maxSize;

      if ((isBelowThreshold && exceedsMinSize) || exceedsMaxSize) {
        breakpoints.push(i);
        currentChunkStart = i;
        currentChunkSize = 0;
      }
    }

    breakpoints.push(sentences.length);
    return breakpoints;
  }

  private cosineSimilarity(a: number[], b: number[]): number {
    let dotProduct = 0;
    let normA = 0;
    let normB = 0;

    for (let i = 0; i < a.length; i++) {
      dotProduct += a[i] * b[i];
      normA += a[i] * a[i];
      normB += b[i] * b[i];
    }

    if (normA === 0 || normB === 0) return 0;

    return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
  }

  private createChunksFromBreakpoints(
    sentences: SentenceWithEmbedding[],
    breakpoints: number[]
  ): Chunk[] {
    const chunks: Chunk[] = [];

    for (let i = 0; i < breakpoints.length - 1; i++) {
      const startIdx = breakpoints[i];
      const endIdx = breakpoints[i + 1];

      const chunkSentences = sentences.slice(startIdx, endIdx);
      const content = chunkSentences.map(s => s.text).join(' ');
      const startChar = chunkSentences[0]?.startChar || 0;
      const endChar = chunkSentences[chunkSentences.length - 1]?.endChar || startChar;

      chunks.push({
        content,
        index: i,
        startChar,
        endChar,
      });
    }

    return chunks;
  }

  private createSingleChunk(
    text: string,
    sentences: Array<{ text: string; startChar: number; endChar: number }>
  ): Chunk[] {
    return [{
      content: text.trim(),
      index: 0,
      startChar: sentences[0]?.startChar || 0,
      endChar: sentences[sentences.length - 1]?.endChar || text.length,
    }];
  }
}

