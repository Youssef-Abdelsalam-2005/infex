export interface Chunk {
  content: string;
  index: number;
  startChar: number;
  endChar: number;
}

export interface ChunkingOptions {
  size?: number;
  overlap?: number;
  separators?: string[];
  similarityThreshold?: number;
}

export interface ChunkerStrategy {
  chunk(text: string, options?: ChunkingOptions): Promise<Chunk[]>;
}

