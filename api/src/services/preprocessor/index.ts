export type ContentType =
  | 'prose'
  | 'code'
  | 'table'
  | 'list'
  | 'heading'
  | 'metadata';

export interface ContentSegment {
  type: ContentType;
  content: string;
  level?: number;
  pageNumber?: number;
}

export interface PreprocessedDocument {
  segments: ContentSegment[];
  headings: Array<{
    text: string;
    level: number;
    index: number;
  }>;
  hasCode: boolean;
  hasTables: boolean;
  estimatedTokens: number;
}

export class DocumentPreprocessor {
  detectContentType(text: string): ContentType {
    const trimmed = text.trim();
    
    if (this.isCodeBlock(trimmed)) {
      return 'code';
    }
    
    if (this.isTable(trimmed)) {
      return 'table';
    }
    
    if (this.isList(trimmed)) {
      return 'list';
    }
    
    if (this.isHeading(trimmed)) {
      return 'heading';
    }
    
    return 'prose';
  }

  private isCodeBlock(text: string): boolean {
    const patterns = [
      /^```[\s\S]*```$/m,
      /^(function|const|let|var|class|import|export|if|for|while)\s/m,
      /[{};]\s*$/m,
      /^(def|class|import|from)\s/m,
      /^(public|private|protected)\s/m,
    ];

    return patterns.some(pattern => pattern.test(text));
  }

  private isTable(text: string): boolean {
    const patterns = [
      /\|.+\|/,
      /^[\-+]+\s*$/m,
      /\t.+\t/,
    ];

    return patterns.some(pattern => pattern.test(text));
  }

  private isList(text: string): boolean {
    const patterns = [
      /^[\s]*[-*+][\s]/m,
      /^[\s]*\d+[.)][\s]/m,
    ];

    return patterns.some(pattern => pattern.test(text));
  }

  private isHeading(text: string): boolean {
    const patterns = [
      /^#{1,6}\s+/m,
      /^[A-Z][A-Z\s]{3,50}$/m,
    ];

    if (patterns.some(pattern => pattern.test(text))) {
      return true;
    }

    const lines = text.split('\n');
    const isShortUnpunctuatedLine = lines.length === 1 && text.length < 100 && !text.match(/[.!?]$/);
    if (isShortUnpunctuatedLine) {
      return true;
    }

    return false;
  }

  getHeadingLevel(text: string): number {
    const markdownHeadingMatch = text.match(/^(#{1,6})\s+/);
    if (markdownHeadingMatch) {
      return markdownHeadingMatch[1].length;
    }
    return 1;
  }

  preprocess(text: string, pages?: string[]): PreprocessedDocument {
    const segments: ContentSegment[] = [];
    const headings: Array<{ text: string; level: number; index: number }> = [];
    let hasCode = false;
    let hasTables = false;
    let estimatedTokens = 0;

    const rawSegments = this.splitIntoSegments(text, pages);

    for (let i = 0; i < rawSegments.length; i++) {
      const segmentText = rawSegments[i].text;
      const pageNumber = rawSegments[i].pageNumber;
      
      const type = this.detectContentType(segmentText);
      const segment: ContentSegment = {
        type,
        content: segmentText,
        pageNumber,
      };

      if (type === 'heading') {
        segment.level = this.getHeadingLevel(segmentText);
        headings.push({
          text: segmentText.replace(/^#+\s*/, '').trim(),
          level: segment.level,
          index: segments.length,
        });
      }

      if (type === 'code') hasCode = true;
      if (type === 'table') hasTables = true;

      estimatedTokens += Math.ceil(segmentText.length / 4);

      segments.push(segment);
    }

    return {
      segments,
      headings,
      hasCode,
      hasTables,
      estimatedTokens,
    };
  }

  private splitIntoSegments(text: string, pages?: string[]): Array<{ text: string; pageNumber?: number }> {
    const segments: Array<{ text: string; pageNumber?: number }> = [];

    // Filter pages to only valid strings
    const validPages = pages?.filter((p): p is string => typeof p === 'string' && p.length > 0);

    if (validPages && validPages.length > 0) {
      for (let pageNum = 0; pageNum < validPages.length; pageNum++) {
        const pageSegments = this.splitPageIntoSegments(validPages[pageNum]);
        for (const segment of pageSegments) {
          segments.push({
            text: segment,
            pageNumber: pageNum + 1,
          });
        }
      }
    } else if (text && typeof text === 'string') {
      const rawSegments = this.splitPageIntoSegments(text);
      for (const segment of rawSegments) {
        segments.push({ text: segment });
      }
    }

    return segments;
  }

  private splitPageIntoSegments(text: string): string[] {
    const paragraphs = text.split(/\n\n+/).filter(p => p.trim().length > 0);

    const segments: string[] = [];

    for (const paragraph of paragraphs) {
      if (paragraph.startsWith('```')) {
        segments.push(paragraph);
        continue;
      }

      if (paragraph.includes('|')) {
        segments.push(paragraph);
        continue;
      }

      if (paragraph.length > 500) {
        const sentences = paragraph.match(/[^.!?]+[.!?]+\s*/g) || [paragraph];
        let currentChunk = '';

        for (const sentence of sentences) {
          if (currentChunk.length + sentence.length < 300) {
            currentChunk += sentence;
          } else {
            if (currentChunk) segments.push(currentChunk.trim());
            currentChunk = sentence;
          }
        }

        if (currentChunk) segments.push(currentChunk.trim());
      } else {
        segments.push(paragraph.trim());
      }
    }

    return segments;
  }
}

export const preprocessor = new DocumentPreprocessor();
