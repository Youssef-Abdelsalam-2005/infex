import { parsePdf } from './pdf';
import { parseDocx } from './docx';
import { parseText } from './text';
import { parseMarkdown } from './markdown';
import type { ParsedDocument } from './types';

export type { ParsedDocument, PageScreenshot } from './types';

// Normalize MIME type by removing parameters (e.g., "text/plain;charset=utf-8" -> "text/plain")
function normalizeMimeType(mimeType: string): string {
  return mimeType.split(';')[0].trim().toLowerCase();
}

export async function parseFile(filePath: string, mimeType: string): Promise<ParsedDocument> {
  const normalized = normalizeMimeType(mimeType);

  switch (normalized) {
    case 'application/pdf':
      return parsePdf(filePath);
    case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
      return parseDocx(filePath);
    case 'text/markdown':
    case 'text/x-markdown': {
      const text = await parseMarkdown(filePath);
      return { text, pages: [text], metadata: {}, pageCount: 1, screenshots: [] };
    }
    case 'text/plain':
    case 'application/json': {
      const text = await parseText(filePath);
      return { text, pages: [text], metadata: {}, pageCount: 1, screenshots: [] };
    }
    default:
      // Try to detect by file extension if MIME type is not recognized
      if (filePath.endsWith('.md') || filePath.endsWith('.markdown')) {
        const text = await parseMarkdown(filePath);
        return { text, pages: [text], metadata: {}, pageCount: 1, screenshots: [] };
      }
      if (filePath.endsWith('.txt') || filePath.endsWith('.text')) {
        const text = await parseText(filePath);
        return { text, pages: [text], metadata: {}, pageCount: 1, screenshots: [] };
      }
      throw new Error(`Unsupported mime type: ${mimeType} (normalized: ${normalized})`);
  }
}
