# Workstream 1: LiteParse Integration & Ingestion Pipeline

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the text-only `unpdf` PDF parser with LiteParse for OCR, layout preservation, and page screenshot capabilities, then add VLM-powered image understanding for visual content in documents.

**Architecture:** LiteParse is a TypeScript-native PDF parser that runs in the same Bun runtime — no sidecar needed. It replaces `unpdf` in the parser worker. A new VLM worker step sends page screenshots to a vision-language model (via OpenRouter) to generate searchable text descriptions of visual content. The chunks table gets two new columns (`content_type`, `page_number`) for source tracking.

**Tech Stack:** LiteParse, Tesseract.js (bundled with LiteParse), OpenRouter API (VLM), Drizzle ORM (migration), BullMQ (new queue)

---

## File Structure

| Action | Path | Responsibility |
|--------|------|---------------|
| Modify | `api/package.json` | Add liteparse, remove unpdf |
| Rewrite | `api/src/services/parser/pdf.ts` | LiteParse PDF parsing |
| Create | `api/src/services/parser/types.ts` | Shared ParsedDocument type |
| Modify | `api/src/services/parser/docx.ts` | Return ParsedDocument type |
| Modify | `api/src/db/schema.ts` | Add content_type, page_number to chunks |
| Create | `api/src/db/migrations/add-chunk-content-type.ts` | Drizzle migration |
| Create | `api/src/workers/vlm.worker.ts` | VLM image understanding worker |
| Modify | `api/src/workers/parser.worker.ts` | Pass page screenshots downstream |
| Modify | `api/src/workers/chunker.worker.ts` | Store page_number on chunks |
| Modify | `api/src/workers/index.ts` | Register VLM worker |
| Modify | `api/src/lib/queue.ts` | Add VLM queue |
| Create | `api/src/services/vlm.ts` | OpenRouter VLM client |
| Create | `api/tests/services/parser/pdf.test.ts` | PDF parser tests |
| Create | `api/tests/services/vlm.test.ts` | VLM service tests |
| Create | `api/tests/workers/vlm.worker.test.ts` | VLM worker tests |

---

### Task 1: Add LiteParse Dependency

**Files:**
- Modify: `api/package.json`

- [ ] **Step 1: Install liteparse and remove unpdf**

```bash
cd /home/yxa/Work/uni/infex/api
bun add liteparse
bun remove unpdf
```

- [ ] **Step 2: Verify installation**

```bash
cd /home/yxa/Work/uni/infex/api
bun pm ls | grep -E 'liteparse|unpdf'
```

Expected: `liteparse` listed, `unpdf` absent.

- [ ] **Step 3: Commit**

```bash
cd /home/yxa/Work/uni/infex/api
git add package.json bun.lockb
git commit -m "feat: replace unpdf with liteparse for PDF parsing"
```

---

### Task 2: Define Shared ParsedDocument Type

**Files:**
- Create: `api/src/services/parser/types.ts`

- [ ] **Step 1: Create the shared type file**

```typescript
// api/src/services/parser/types.ts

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
```

- [ ] **Step 2: Commit**

```bash
git add api/src/services/parser/types.ts
git commit -m "feat: add shared ParsedDocument type with screenshot support"
```

---

### Task 3: Rewrite PDF Parser with LiteParse

**Files:**
- Rewrite: `api/src/services/parser/pdf.ts`
- Test: `api/tests/services/parser/pdf.test.ts`

- [ ] **Step 1: Write the failing test**

Create `api/tests/services/parser/pdf.test.ts`:

```typescript
import { describe, it, expect } from 'bun:test';
import { parsePdf } from '../../../src/services/parser/pdf';
import { join } from 'path';

// Use a simple test PDF — place a sample.pdf in api/tests/fixtures/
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
    // Each screenshot should have required fields
    if (result.screenshots && result.screenshots.length > 0) {
      const shot = result.screenshots[0];
      expect(shot.pageNumber).toBeGreaterThan(0);
      expect(shot.imageBase64).toBeTruthy();
      expect(typeof shot.hasVisualContent).toBe('boolean');
    }
  });
});
```

- [ ] **Step 2: Create test fixture directory and add a sample PDF**

```bash
mkdir -p /home/yxa/Work/uni/infex/api/tests/fixtures
# Copy any small PDF into this directory:
cp /home/yxa/Work/uni/infex/documents/*.pdf /home/yxa/Work/uni/infex/api/tests/fixtures/sample.pdf 2>/dev/null || echo "Place a sample.pdf in api/tests/fixtures/"
```

- [ ] **Step 3: Run test to verify it fails**

```bash
cd /home/yxa/Work/uni/infex/api
bun test tests/services/parser/pdf.test.ts
```

Expected: FAIL — the current `parsePdf` doesn't return `screenshots`.

- [ ] **Step 4: Rewrite the PDF parser**

Replace `api/src/services/parser/pdf.ts` with:

```typescript
// api/src/services/parser/pdf.ts
import { readFile } from 'fs/promises';
import { LiteParse } from 'liteparse';
import type { ParsedDocument, PageScreenshot } from './types';

export async function parsePdf(filePath: string): Promise<ParsedDocument> {
  const dataBuffer = await readFile(filePath);

  const parser = new LiteParse();
  const result = await parser.parse(dataBuffer, {
    ocr: true,
    screenshots: true,
    preserveLayout: true,
  });

  const pages: string[] = result.pages.map((p: any) => p.text);
  const fullText = pages.join('\n\n---PAGE BREAK---\n\n');

  const screenshots: PageScreenshot[] = result.pages
    .filter((p: any) => p.screenshot)
    .map((p: any, _i: number) => ({
      pageNumber: p.pageNumber,
      imageBase64: p.screenshot,
      hasVisualContent: p.hasImages || p.hasDiagrams || false,
    }));

  return {
    text: fullText,
    pages,
    metadata: {
      title: result.metadata?.title ?? null,
      author: result.metadata?.author ?? null,
      subject: result.metadata?.subject ?? null,
      keywords: result.metadata?.keywords ?? null,
      creator: result.metadata?.creator ?? null,
      producer: result.metadata?.producer ?? null,
      creationDate: result.metadata?.creationDate ?? null,
      modificationDate: result.metadata?.modificationDate ?? null,
    },
    pageCount: result.pages.length,
    screenshots,
  };
}
```

> **Note:** The exact LiteParse API (constructor, method names, option keys) must be verified against the LiteParse documentation at implementation time. The structure above follows the patterns from the LiteParse README. Adjust `parser.parse()` options and result property names as needed.

- [ ] **Step 5: Run test to verify it passes**

```bash
cd /home/yxa/Work/uni/infex/api
bun test tests/services/parser/pdf.test.ts
```

Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add api/src/services/parser/pdf.ts api/src/services/parser/types.ts api/tests/
git commit -m "feat: rewrite PDF parser to use LiteParse with OCR and screenshots"
```

---

### Task 4: Update DOCX Parser to Return ParsedDocument

**Files:**
- Modify: `api/src/services/parser/docx.ts`

- [ ] **Step 1: Update docx.ts to return ParsedDocument**

```typescript
// api/src/services/parser/docx.ts
import mammoth from 'mammoth';
import type { ParsedDocument } from './types';

export async function parseDocx(filePath: string): Promise<ParsedDocument> {
  const result = await mammoth.extractRawText({ path: filePath });
  const text = result.value;

  return {
    text,
    pages: [text], // mammoth doesn't have page-level extraction
    metadata: {},
    pageCount: 1,
    screenshots: [], // no screenshots for DOCX
  };
}
```

- [ ] **Step 2: Commit**

```bash
git add api/src/services/parser/docx.ts
git commit -m "refactor: update DOCX parser to return ParsedDocument type"
```

---

### Task 5: Update Parser Worker to Pass Screenshots Downstream

**Files:**
- Modify: `api/src/workers/parser.worker.ts`

- [ ] **Step 1: Update parser worker to include screenshots in job data**

In `api/src/workers/parser.worker.ts`, update the section where the parser result is passed to the preprocessor queue. After parsing, include the screenshots array in the job data enqueued to the preprocessor (or directly to VLM queue):

Find the line where the parser enqueues to `queues.preprocessor` and add the `screenshots` field:

```typescript
// In the parser worker, after calling parsePdf/parseDocx:
await queues.preprocessor.add('preprocess', {
  documentId: job.data.documentId,
  text: parsed.text,
  pages: parsed.pages,
  metadata: parsed.metadata,
  pageCount: parsed.pageCount,
  screenshots: parsed.screenshots || [],
  chunkingStrategy: job.data.chunkingStrategy,
});
```

- [ ] **Step 2: Commit**

```bash
git add api/src/workers/parser.worker.ts
git commit -m "feat: pass page screenshots through parser worker to pipeline"
```

---

### Task 6: Database Migration — Add content_type and page_number to Chunks

**Files:**
- Modify: `api/src/db/schema.ts`
- Create: `api/src/db/migrations/add-chunk-content-type.ts`

- [ ] **Step 1: Update the chunks table schema**

In `api/src/db/schema.ts`, add two columns to the `chunks` table:

```typescript
// Add these imports at top if not present:
import { pgEnum } from 'drizzle-orm/pg-core';

// Add before chunks table definition:
export const contentTypeEnum = pgEnum('content_type', ['text', 'table', 'image_description']);
```

Add to the chunks table columns:

```typescript
contentType: contentTypeEnum('content_type').default('text').notNull(),
pageNumber: integer('page_number'),
```

- [ ] **Step 2: Create the migration file**

```typescript
// api/src/db/migrations/add-chunk-content-type.ts
import { sql } from 'drizzle-orm';
import { db } from '../index';

export async function up() {
  await db.execute(sql`
    DO $$ BEGIN
      CREATE TYPE content_type AS ENUM ('text', 'table', 'image_description');
    EXCEPTION
      WHEN duplicate_object THEN null;
    END $$;
  `);

  await db.execute(sql`
    ALTER TABLE chunks
    ADD COLUMN IF NOT EXISTS content_type content_type NOT NULL DEFAULT 'text';
  `);

  await db.execute(sql`
    ALTER TABLE chunks
    ADD COLUMN IF NOT EXISTS page_number integer;
  `);
}

export async function down() {
  await db.execute(sql`ALTER TABLE chunks DROP COLUMN IF EXISTS content_type;`);
  await db.execute(sql`ALTER TABLE chunks DROP COLUMN IF EXISTS page_number;`);
  await db.execute(sql`DROP TYPE IF EXISTS content_type;`);
}
```

- [ ] **Step 3: Run the migration**

```bash
cd /home/yxa/Work/uni/infex/api
bun run api/src/db/migrations/add-chunk-content-type.ts
```

Or if using Drizzle Kit:

```bash
cd /home/yxa/Work/uni/infex/api
bunx drizzle-kit generate
bunx drizzle-kit migrate
```

- [ ] **Step 4: Commit**

```bash
git add api/src/db/schema.ts api/src/db/migrations/
git commit -m "feat: add content_type and page_number columns to chunks table"
```

---

### Task 7: Update Chunker Worker to Store page_number

**Files:**
- Modify: `api/src/workers/chunker.worker.ts`

- [ ] **Step 1: Update chunk insertion to include page_number**

In the chunker worker, where chunks are inserted into the database, calculate the page number from the chunk's position in the text (using `---PAGE BREAK---` markers) and include it:

```typescript
// In chunkerWorker, when inserting chunks:
function getPageNumber(text: string, startChar: number): number {
  const textBefore = text.substring(0, startChar);
  const pageBreaks = textBefore.split('---PAGE BREAK---').length;
  return pageBreaks; // 1-indexed
}

// When inserting each chunk:
await db.insert(chunks).values({
  documentId: job.data.documentId,
  chunkIndex: i,
  content: chunk.content,
  startChar: chunk.startChar,
  endChar: chunk.endChar,
  contentType: 'text',
  pageNumber: getPageNumber(job.data.text, chunk.startChar),
  metadata: {},
});
```

- [ ] **Step 2: Commit**

```bash
git add api/src/workers/chunker.worker.ts
git commit -m "feat: store page_number on chunks during chunking"
```

---

### Task 8: Create VLM Service

**Files:**
- Create: `api/src/services/vlm.ts`
- Test: `api/tests/services/vlm.test.ts`

- [ ] **Step 1: Write the failing test**

Create `api/tests/services/vlm.test.ts`:

```typescript
import { describe, it, expect, mock } from 'bun:test';
import { describePageImage } from '../../src/services/vlm';

// Mock the fetch call to OpenRouter
const mockFetch = mock(() =>
  Promise.resolve(
    new Response(
      JSON.stringify({
        choices: [
          {
            message: {
              content:
                'This page contains a bar chart showing quarterly revenue from Q1-Q4 2025, with values ranging from $2.1M to $3.8M. There is also a table below the chart with exact figures.',
            },
          },
        ],
      })
    )
  )
);

describe('describePageImage', () => {
  it('sends base64 image to VLM and returns text description', async () => {
    globalThis.fetch = mockFetch as any;

    const description = await describePageImage(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      1
    );

    expect(description).toBeTruthy();
    expect(description.length).toBeGreaterThan(10);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it('includes page number in the prompt', async () => {
    globalThis.fetch = mockFetch as any;

    await describePageImage('base64data', 5);

    const callArgs = mockFetch.mock.calls[0];
    const body = JSON.parse((callArgs as any)[1].body);
    const userMessage = body.messages.find((m: any) => m.role === 'user');
    expect(JSON.stringify(userMessage.content)).toContain('page 5');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd /home/yxa/Work/uni/infex/api
bun test tests/services/vlm.test.ts
```

Expected: FAIL — module not found.

- [ ] **Step 3: Implement the VLM service**

```typescript
// api/src/services/vlm.ts

const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;
const OPENROUTER_BASE_URL = 'https://openrouter.ai/api/v1';
const VLM_MODEL = process.env.VLM_MODEL || 'google/gemini-2.0-flash-001';

export async function describePageImage(
  imageBase64: string,
  pageNumber: number
): Promise<string> {
  const response = await fetch(`${OPENROUTER_BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${OPENROUTER_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: VLM_MODEL,
      messages: [
        {
          role: 'system',
          content:
            'You are a document analysis assistant. Describe the visual content on this document page in detail. Include descriptions of any charts, diagrams, images, tables, or other visual elements. Focus on the information conveyed, not the visual styling. Be thorough but concise.',
        },
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: `Describe all visual content on page ${pageNumber} of this document. Include any charts, diagrams, tables, images, or other non-text elements. What information do they convey?`,
            },
            {
              type: 'image_url',
              image_url: {
                url: `data:image/png;base64,${imageBase64}`,
              },
            },
          ],
        },
      ],
      max_tokens: 1000,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`VLM request failed (${response.status}): ${errorText}`);
  }

  const data = await response.json();
  return data.choices[0].message.content;
}
```

- [ ] **Step 4: Run test to verify it passes**

```bash
cd /home/yxa/Work/uni/infex/api
bun test tests/services/vlm.test.ts
```

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add api/src/services/vlm.ts api/tests/services/vlm.test.ts
git commit -m "feat: add VLM service for image description via OpenRouter"
```

---

### Task 9: Create VLM Worker

**Files:**
- Create: `api/src/workers/vlm.worker.ts`
- Modify: `api/src/workers/index.ts`
- Modify: `api/src/lib/queue.ts`
- Test: `api/tests/workers/vlm.worker.test.ts`

- [ ] **Step 1: Add VLM queue to queue.ts**

In `api/src/lib/queue.ts`, add the VLM queue to the `queues` object:

```typescript
export const queues = {
  parser: new Queue('parser', { connection }),
  preprocessor: new Queue('preprocessor', { connection }),
  chunker: new Queue('chunker', { connection }),
  contextEnricher: new Queue('context-enricher', { connection }),
  embedder: new Queue('embedder', { connection }),
  vlm: new Queue('vlm', { connection }),
};
```

- [ ] **Step 2: Create the VLM worker**

```typescript
// api/src/workers/vlm.worker.ts
import type { Job } from 'bullmq';
import { db } from '../db';
import { chunks } from '../db/schema';
import { describePageImage } from '../services/vlm';
import { queues } from '../lib/queue';

interface VlmJobData {
  documentId: string;
  pageNumber: number;
  imageBase64: string;
}

export async function vlmWorker(job: Job<VlmJobData>) {
  const { documentId, pageNumber, imageBase64 } = job.data;

  const description = await describePageImage(imageBase64, pageNumber);

  // Insert as a chunk with content_type 'image_description'
  const [inserted] = await db
    .insert(chunks)
    .values({
      documentId,
      chunkIndex: -1, // Will be reindexed; negative signals it's supplementary
      content: description,
      contentType: 'image_description',
      pageNumber,
      metadata: { source: 'vlm', model: process.env.VLM_MODEL || 'google/gemini-2.0-flash-001' },
    })
    .returning({ id: chunks.id });

  // Enqueue for embedding so the description becomes searchable
  await queues.embedder.add('embed-vlm', {
    documentId,
    chunkId: inserted.id,
    content: description,
    questions: [], // No question generation for image descriptions
  });

  return { status: 'described', chunkId: inserted.id, pageNumber };
}
```

- [ ] **Step 3: Register VLM worker in index.ts**

In `api/src/workers/index.ts`, add:

```typescript
import { vlmWorker } from './vlm.worker';

// Inside startWorkers():
createWorker('vlm', vlmWorker);
```

- [ ] **Step 4: Commit**

```bash
git add api/src/workers/vlm.worker.ts api/src/workers/index.ts api/src/lib/queue.ts
git commit -m "feat: add VLM worker for image description and embedding"
```

---

### Task 10: Wire Screenshots into Pipeline

**Files:**
- Modify: `api/src/workers/parser.worker.ts`

- [ ] **Step 1: Enqueue VLM jobs for pages with visual content**

In the parser worker, after parsing and enqueuing the preprocessor job, also enqueue VLM jobs for pages that have visual content:

```typescript
// After enqueuing preprocessor job, add:
const screenshots = parsed.screenshots || [];
const visualPages = screenshots.filter((s) => s.hasVisualContent);

for (const screenshot of visualPages) {
  await queues.vlm.add('describe-page', {
    documentId: job.data.documentId,
    pageNumber: screenshot.pageNumber,
    imageBase64: screenshot.imageBase64,
  });
}

// Log for observability
if (visualPages.length > 0) {
  console.log(
    `[parser] Enqueued ${visualPages.length} VLM jobs for document ${job.data.documentId}`
  );
}
```

- [ ] **Step 2: Commit**

```bash
git add api/src/workers/parser.worker.ts
git commit -m "feat: enqueue VLM jobs for pages with visual content"
```

---

### Task 11: Update Query Route to Return content_type and page_number

**Files:**
- Modify: `api/src/routes/query.ts`

- [ ] **Step 1: Include content_type and page_number in search results**

In the query route, where chunk data is fetched from the database and returned in results, add the new fields to the response:

```typescript
// When building the result objects from Qdrant matches + DB chunks:
// Add content_type and page_number to each result item:
{
  ...existingFields,
  content_type: chunk.contentType,
  page_number: chunk.pageNumber,
}
```

- [ ] **Step 2: Commit**

```bash
git add api/src/routes/query.ts
git commit -m "feat: include content_type and page_number in query results"
```

---

### Task 12: Integration Test with Sample PDF

**Files:**
- Create: `api/tests/integration/ingestion.test.ts`

- [ ] **Step 1: Write an integration test that validates the full parse flow**

```typescript
import { describe, it, expect } from 'bun:test';
import { parsePdf } from '../../src/services/parser/pdf';
import { join } from 'path';

const FIXTURES = join(import.meta.dir, '../fixtures');

describe('PDF ingestion integration', () => {
  it('parses a text-heavy PDF and extracts content', async () => {
    const result = await parsePdf(join(FIXTURES, 'sample.pdf'));

    expect(result.text.length).toBeGreaterThan(50);
    expect(result.pageCount).toBeGreaterThan(0);
    expect(result.pages.length).toBe(result.pageCount);
    expect(result.metadata).toBeDefined();
  });

  it('generates screenshots for all pages', async () => {
    const result = await parsePdf(join(FIXTURES, 'sample.pdf'));

    expect(result.screenshots).toBeDefined();
    expect(result.screenshots!.length).toBeGreaterThan(0);

    for (const shot of result.screenshots!) {
      expect(shot.pageNumber).toBeGreaterThanOrEqual(1);
      expect(shot.imageBase64.length).toBeGreaterThan(100);
      expect(typeof shot.hasVisualContent).toBe('boolean');
    }
  });
});
```

- [ ] **Step 2: Run integration test**

```bash
cd /home/yxa/Work/uni/infex/api
bun test tests/integration/ingestion.test.ts
```

Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add api/tests/integration/
git commit -m "test: add PDF ingestion integration tests"
```

---

### Task 13: Add VLM Enable/Disable Config

**Files:**
- Modify: `api/src/workers/parser.worker.ts`

- [ ] **Step 1: Make VLM processing configurable via env var**

At the top of the parser worker, add:

```typescript
const VLM_ENABLED = process.env.VLM_ENABLED !== 'false'; // enabled by default
```

Wrap the VLM enqueueing in Task 10 with the flag:

```typescript
if (VLM_ENABLED) {
  const screenshots = parsed.screenshots || [];
  const visualPages = screenshots.filter((s) => s.hasVisualContent);

  for (const screenshot of visualPages) {
    await queues.vlm.add('describe-page', {
      documentId: job.data.documentId,
      pageNumber: screenshot.pageNumber,
      imageBase64: screenshot.imageBase64,
    });
  }
}
```

- [ ] **Step 2: Document the env var**

Add to any existing env documentation or `.env.example`:

```
# Set to 'false' to disable VLM image understanding (saves cost for text-only deployments)
VLM_ENABLED=true
VLM_MODEL=google/gemini-2.0-flash-001
```

- [ ] **Step 3: Commit**

```bash
git add api/src/workers/parser.worker.ts
git commit -m "feat: add VLM_ENABLED env var to toggle image understanding"
```
