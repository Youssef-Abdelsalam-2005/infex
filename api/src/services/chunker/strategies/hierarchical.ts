import { Chunk, ChunkingOptions } from '../types';
import { ContentSegment } from '../../preprocessor';

export interface HierarchicalChunk extends Chunk {
  parentChunkId?: string;
  sectionPath: string;
  level: number;
  contentType: string;
  pageNumber?: number;
}

interface HeadingInfo {
  text: string;
  level: number;
  index: number;
}

export class HierarchicalStrategy {
  async chunkFromSegments(
    segments: ContentSegment[],
    headings: HeadingInfo[],
    options?: ChunkingOptions
  ): Promise<HierarchicalChunk[]> {
    const targetSize = options?.size || 512;
    const maxSize = targetSize * 1.5;

    const chunks: HierarchicalChunk[] = [];
    let currentChunk: ContentSegment[] = [];
    let currentSize = 0;
    let currentSectionPath = '';
    let currentLevel = 0;
    let chunkIndex = 0;

    const getSectionPath = (segmentIndex: number): { path: string; level: number } => {
      const applicableHeadings = headings
        .filter(h => h.index <= segmentIndex)
        .sort((a, b) => b.level - a.level);

      if (applicableHeadings.length === 0) {
        return { path: 'Document', level: 0 };
      }

      const deepestHeading = applicableHeadings[0];
      const pathParts = applicableHeadings
        .filter(h => h.level <= deepestHeading.level)
        .sort((a, b) => a.index - b.index)
        .map(h => h.text);

      return {
        path: pathParts.join(' > '),
        level: deepestHeading.level,
      };
    };

    const flushChunk = () => {
      if (currentChunk.length === 0) return;

      const content = currentChunk.map(s => s.content).join('\n\n');
      const startChar = currentChunk[0]?.pageNumber
        ? currentChunk[0].pageNumber * 10000
        : chunkIndex * maxSize;

      chunks.push({
        content,
        index: chunkIndex++,
        startChar,
        endChar: startChar + content.length,
        sectionPath: currentSectionPath,
        level: currentLevel,
        contentType: this.determineContentType(currentChunk),
        pageNumber: currentChunk.find(s => s.pageNumber)?.pageNumber,
      });

      currentChunk = [];
      currentSize = 0;
    };

    for (let i = 0; i < segments.length; i++) {
      const segment = segments[i];
      const { path, level } = getSectionPath(i);

      const sectionChanged = path !== currentSectionPath && currentChunk.length > 0;
      const wouldExceedMax = currentSize + segment.content.length > maxSize;
      const isHeading = segment.type === 'heading';

      if (sectionChanged || (wouldExceedMax && !isHeading)) {
        flushChunk();
      }

      currentSectionPath = path;
      currentLevel = level;
      currentChunk.push(segment);
      currentSize += segment.content.length;

      if (isHeading && currentChunk.length > 1) {
        flushChunk();
      }
    }

    flushChunk();

    return this.buildParentRelationships(chunks);
  }

  private determineContentType(segments: ContentSegment[]): string {
    const typeCounts = new Map<string, number>();

    for (const segment of segments) {
      const count = typeCounts.get(segment.type) || 0;
      typeCounts.set(segment.type, count + 1);
    }

    let dominantType = 'prose';
    let maxCount = 0;

    for (const [type, count] of typeCounts) {
      if (count > maxCount) {
        maxCount = count;
        dominantType = type;
      }
    }

    return dominantType;
  }

  private buildParentRelationships(chunks: HierarchicalChunk[]): HierarchicalChunk[] {
    const result: HierarchicalChunk[] = [];

    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];

      if (chunk.level === 0) {
        result.push(chunk);
        continue;
      }

      let parentId: string | undefined;

      for (let j = i - 1; j >= 0; j--) {
        if (chunks[j].level < chunk.level) {
          parentId = `${chunks[j].index}`;
          break;
        }
      }

      result.push({
        ...chunk,
        parentChunkId: parentId,
      });
    }

    return result;
  }
}
