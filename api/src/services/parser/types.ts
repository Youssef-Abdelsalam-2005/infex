export interface PageScreenshot {
  pageNumber: number;
  /** Base64-encoded PNG screenshot of the page */
  imageBase64: string;
  /** Whether the page likely contains visual content (diagrams, charts, images) */
  hasVisualContent: boolean;
}

export interface ParsedDocument {
  /** Full extracted text, pages joined with page break markers */
  text: string;
  /** Per-page text content */
  pages: string[];
  /** Document metadata (title, author, dates, etc.) */
  metadata: Record<string, unknown>;
  /** Total number of pages */
  pageCount: number;
  /** Page screenshots for pages with visual content (PDF only) */
  screenshots?: PageScreenshot[];
}
