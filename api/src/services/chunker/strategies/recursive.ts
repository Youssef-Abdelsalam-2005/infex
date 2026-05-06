import { Chunk, ChunkingOptions } from '../types';

export class RecursiveStrategy {
  async chunk(text: string, options?: ChunkingOptions): Promise<Chunk[]> {
    const size = options?.size || 512;
    // Default to 15% overlap if not specified
    const overlap = options?.overlap ?? Math.floor(size * 0.15);
    const separators = options?.separators || ["\n\n", "\n", " ", ""];
    
    const chunks: Chunk[] = [];
    let chunkIndex = 0;

    const splitText = (text: string, separatorIndex: number): string[] => {
      if (separatorIndex >= separators.length) {
        return [text];
      }
      
      const separator = separators[separatorIndex];
      const parts = text.split(separator);
      const result: string[] = [];
      
      let currentPart = "";
      
      for (const part of parts) {
        const nextPart = currentPart ? currentPart + separator + part : part;
        
        if (nextPart.length > size) {
          if (currentPart) {
            result.push(currentPart);
            currentPart = "";
          }
          if (part.length > size) {
             // Recurse with next separator
             result.push(...splitText(part, separatorIndex + 1));
          } else {
             currentPart = part;
          }
        } else {
          currentPart = nextPart;
        }
      }
      
      if (currentPart) {
        result.push(currentPart);
      }
      
      return result;
    };

    const textChunks = splitText(text, 0);
    
    // Apply overlap between chunks
    const overlappedChunks: string[] = [];
    for (let i = 0; i < textChunks.length; i++) {
      const chunk = textChunks[i];
      
      if (i === 0) {
        overlappedChunks.push(chunk);
      } else {
        // Add overlap from previous chunk
        const prevChunk = textChunks[i - 1];
        const overlapText = prevChunk.slice(-overlap);
        overlappedChunks.push(overlapText + chunk);
      }
    }
    
    let currentStart = 0;
    for (const content of overlappedChunks) {
        chunks.push({
            content,
            index: chunkIndex++,
            startChar: currentStart,
            endChar: currentStart + content.length
        });
        // Adjust start position accounting for overlap
        if (chunkIndex > 1) {
          currentStart = currentStart + content.length - overlap;
        } else {
          currentStart += content.length;
        }
    }

    return chunks;
  }
}
