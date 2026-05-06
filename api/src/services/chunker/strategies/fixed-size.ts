import { Chunk, ChunkingOptions } from '../types';

export class FixedSizeStrategy {
  async chunk(text: string, options?: ChunkingOptions): Promise<Chunk[]> {
    const size = options?.size || 512;
    // Default to 15% overlap if not specified
    const overlap = options?.overlap ?? Math.floor(size * 0.15);
    const chunks: Chunk[] = [];
    
    let start = 0;
    let index = 0;
    
    while (start < text.length) {
      const end = Math.min(start + size, text.length);
      const content = text.slice(start, end);
      
      chunks.push({
        content,
        index,
        startChar: start,
        endChar: end
      });
      
      index++;
      start += size - overlap;
    }
    
    return chunks;
  }
}
