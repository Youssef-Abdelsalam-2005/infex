import mammoth from 'mammoth';
import type { ParsedDocument } from './types';

export async function parseDocx(filePath: string): Promise<ParsedDocument> {
  const result = await mammoth.extractRawText({ path: filePath });
  const text = result.value;

  return {
    text,
    pages: [text],
    metadata: {},
    pageCount: 1,
    screenshots: [],
  };
}
