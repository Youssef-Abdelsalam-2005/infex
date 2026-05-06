import { parsePdf, ParsedDocument } from './pdf';
import { parseDocx } from './docx';
import { parseText } from './text';
import { parseMarkdown } from './markdown';

export interface ParsedFile {
  text: string;
  pages?: string[];
  metadata?: ParsedDocument['metadata'];
  pageCount?: number;
}

// Normalize MIME type by removing parameters (e.g., "text/plain;charset=utf-8" -> "text/plain")
function normalizeMimeType(mimeType: string): string {
  return mimeType.split(';')[0].trim().toLowerCase();
}

export async function parseFile(filePath: string, mimeType: string): Promise<ParsedFile> {
  const normalized = normalizeMimeType(mimeType);

  switch (normalized) {
    case 'application/pdf': {
      const result = await parsePdf(filePath);
      return {
        text: result.text,
        pages: result.pages,
        metadata: result.metadata,
        pageCount: result.pageCount,
      };
    }
    case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
      return { text: await parseDocx(filePath) };
    case 'text/markdown':
    case 'text/x-markdown':
      return { text: await parseMarkdown(filePath) };
    case 'text/plain':
    case 'application/json':
      return { text: await parseText(filePath) };
    default:
      // Try to detect by file extension if MIME type is not recognized
      if (filePath.endsWith('.md') || filePath.endsWith('.markdown')) {
        return { text: await parseMarkdown(filePath) };
      }
      if (filePath.endsWith('.txt') || filePath.endsWith('.text')) {
        return { text: await parseText(filePath) };
      }
      throw new Error(`Unsupported mime type: ${mimeType} (normalized: ${normalized})`);
  }
}
