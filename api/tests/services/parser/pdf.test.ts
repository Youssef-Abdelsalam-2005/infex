import { describe, it, expect } from 'bun:test';
import { parsePdf } from '../../../src/services/parser/pdf';
import { join } from 'path';

const FIXTURES = join(import.meta.dir, '../../fixtures');

describe('parsePdf', () => {
  it('returns a ParsedDocument with text, pages, metadata, and pageCount', async () => {
    const result = await parsePdf(join(FIXTURES, 'sample.pdf'));
    expect(result.text).toBeTruthy();
    expect(result.text.length).toBeGreaterThan(0);
    expect(result.pages).toBeInstanceOf(Array);
    expect(result.pages.length).toBeGreaterThan(0);
    expect(result.pageCount).toBeGreaterThan(0);
    expect(result.pageCount).toBe(result.pages.length);
    expect(result.metadata).toBeDefined();
  });

  it('includes page break markers between pages', async () => {
    const result = await parsePdf(join(FIXTURES, 'sample.pdf'));
    if (result.pageCount > 1) {
      expect(result.text).toContain('---PAGE BREAK---');
    }
  });

  it('returns screenshots array', async () => {
    const result = await parsePdf(join(FIXTURES, 'sample.pdf'));
    expect(result.screenshots).toBeDefined();
    expect(result.screenshots).toBeInstanceOf(Array);
  });
});
