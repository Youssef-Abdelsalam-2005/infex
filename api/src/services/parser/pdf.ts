import { readFile } from 'fs/promises';
import { LiteParse } from '@llamaindex/liteparse';
import type { ParsedDocument, PageScreenshot } from './types';

const parser = new LiteParse({ ocrEnabled: true });

export async function parsePdf(filePath: string): Promise<ParsedDocument> {
  const result = await parser.parse(filePath, true);

  const pages: string[] = result.pages.map((p) => p.text);
  const fullText = pages.join('\n\n---PAGE BREAK---\n\n');

  // Generate screenshots for all pages
  let screenshots: PageScreenshot[] = [];
  try {
    const screenshotResults = await parser.screenshot(filePath, undefined, true);
    screenshots = screenshotResults.map((s) => {
      const pageText = result.pages.find((p) => p.pageNum === s.pageNum)?.text || '';
      // Heuristic: page likely has visual content if text is sparse relative to page area
      const textDensity = pageText.trim().length / Math.max(1, s.width * s.height);
      const hasVisualContent = textDensity < 0.001 || pageText.trim().length < 100;

      return {
        pageNumber: s.pageNum,
        imageBase64: s.imageBuffer.toString('base64'),
        hasVisualContent,
      };
    });
  } catch {
    // Screenshots are optional — don't fail the parse if they fail
    screenshots = [];
  }

  return {
    text: fullText,
    pages,
    metadata: {},
    pageCount: result.pages.length,
    screenshots,
  };
}
