import { Chunk, ChunkingOptions } from '../types';
import { getEmbedding } from '../../embedding';

interface ChunkWithContext extends Chunk {
  contextualizedText: string;
  parentContext: string;
  childContext: string;
}

export class LateChunkingStrategy {
  async chunk(text: string, options?: ChunkingOptions): Promise<ChunkWithContext[]> {
    const targetSize = options?.size || 512;
    const overlapSize = options?.overlap || Math.floor(targetSize * 0.15);

    const baseChunks = this.createBaseChunks(text, targetSize, overlapSize);

    const fullDocEmbedding = await getEmbedding(text.slice(0, 8000));

    const chunksWithContext = await this.addContextualizedText(baseChunks, text);

    return chunksWithContext.map((chunk, index) => ({
      ...chunk,
      index,
    }));
  }

  private createBaseChunks(text: string, targetSize: number, overlapSize: number): Array<{ start: number; end: number }> {
    const chunks: Array<{ start: number; end: number }> = [];

    let start = 0;
    while (start < text.length) {
      let end = Math.min(start + targetSize, text.length);

      if (end < text.length) {
        const nextSpace = text.indexOf(' ', end - 20);
        if (nextSpace !== -1 && nextSpace < end + 20) {
          end = nextSpace;
        }
      }

      chunks.push({ start, end });
      start = end - overlapSize;

      if (start >= text.length - overlapSize) break;
    }

    return chunks;
  }

  private async addContextualizedText(
    baseChunks: Array<{ start: number; end: number }>,
    fullText: string
  ): Promise<ChunkWithContext[]> {
    const contextWindowSize = 200;

    return baseChunks.map((chunk, index) => {
      const chunkText = fullText.slice(chunk.start, chunk.end);

      const prevStart = Math.max(0, chunk.start - contextWindowSize);
      const prevContext = fullText.slice(prevStart, chunk.start);

      const nextEnd = Math.min(fullText.length, chunk.end + contextWindowSize);
      const nextContext = fullText.slice(chunk.end, nextEnd);

      const contextualizedText = `[Previous: ${prevContext}]\n\n${chunkText}\n\n[Next: ${nextContext}]`;

      return {
        content: chunkText,
        index,
        startChar: chunk.start,
        endChar: chunk.end,
        contextualizedText,
        parentContext: prevContext,
        childContext: nextContext,
      };
    });
  }
}
