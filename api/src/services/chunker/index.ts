import { FixedSizeStrategy } from './strategies/fixed-size';
import { RecursiveStrategy } from './strategies/recursive';
import { SemanticStrategy } from './strategies/semantic';
import { HierarchicalStrategy } from './strategies/hierarchical';
import { LateChunkingStrategy } from './strategies/late';
import type { Chunk, ChunkingOptions } from './types';

export type StrategyType = 'fixed' | 'recursive' | 'semantic' | 'hierarchical' | 'late';

export async function chunkText(
  text: string,
  strategy: StrategyType = 'recursive',
  options?: ChunkingOptions
): Promise<Chunk[]> {
  switch (strategy) {
    case 'fixed':
      return new FixedSizeStrategy().chunk(text, options);
    case 'semantic':
      return new SemanticStrategy().chunk(text, options);
    case 'late':
      return new LateChunkingStrategy().chunk(text, options);
    case 'recursive':
    default:
      return new RecursiveStrategy().chunk(text, options);
  }
}

export { HierarchicalStrategy, LateChunkingStrategy };
export type { Chunk, ChunkingOptions };
