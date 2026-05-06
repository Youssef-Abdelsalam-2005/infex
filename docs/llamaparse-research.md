# LlamaParse Research Report

> Prepared 2026-03-30 for infex RAG platform integration evaluation

---

## 1. What It Is

**LlamaParse** is the document parsing component of **LlamaCloud**, built by **LlamaIndex** (the company behind the popular open-source LlamaIndex/LlamaHub frameworks). It brands itself as "the world's first GenAI-native document parsing platform" and an "enterprise platform for agentic OCR and document processing."

- **Current TS SDK**: `@llamaindex/llama-cloud` v1.8.0 (published ~March 2026, npm)
- **API version**: v2 (REST, `https://api.cloud.llamaindex.ai/api/v2/parse`)
- **Old packages (deprecated)**: `@llamaindex/cloud` (deprecated since v4.1.0, migrate by May 2026), `llama-cloud-services` (deprecated, same deadline)
- **New canonical package**: `@llamaindex/llama-cloud` on npm (0 dependencies, built-in TypeScript declarations)
- **GitHub**: https://github.com/run-llama/llama-cloud-ts (TypeScript SDK, 299 commits, active development)

LlamaParse is **not open source** - it is a commercial SaaS product with a free tier.

---

## 2. Capabilities

### Supported Document Types (130+ formats)
- PDF (primary strength, including scanned/image PDFs via OCR)
- Microsoft Word (.doc, .docx)
- Microsoft PowerPoint (.pptx)
- Microsoft Excel (spreadsheets)
- Rich Text Format (.rtf)
- Apple Pages (.pages), Apple Keynote (.key)
- ePub books (.epub)
- HTML
- And dozens more

### OCR
- Built-in OCR with configurable language support
- Configured via `processing_options.ocr_parameters.languages` (e.g., `["en"]`, `["fr"]`)
- Handles scanned PDFs, image-based documents natively

### Tables
- Industry-leading table extraction (LLM-powered since day one)
- Tables returned as structured items with row counts and bounding boxes (`b_box`)
- Can output tables as markdown or structured JSON/CSV
- Configurable via `output_options.markdown.tables.output_tables_as_markdown`

### Image/Diagram/Chart Extraction
- Full image extraction with metadata (size, position on page)
- Page screenshots available via `images_to_save: ["screenshot"]`
- Images returned with presigned URLs for download
- Image metadata accessible via `expand: ["images_content_metadata"]`
- Supports extracting embedded images, charts, and diagrams

### Multi-modal Content
- The "agentic" tiers use LLMs/VLMs (vision language models) to understand visual layout
- Can parse comic books, mathematical equations, complex visual layouts
- Natural-language "parsing instructions" let you guide the parser on what to extract

---

## 3. Output Formats

LlamaParse v2 returns multiple output types, selectable via the `expand` parameter:

| Output Type | Description |
|---|---|
| `text` | Spatial/plain text per page (`result.text.pages[i].text`) |
| `markdown` | Markdown per page (`result.markdown.pages[i].markdown`) |
| `items` | Structured items tree with typed elements (tables, text, headings) with bounding boxes |
| `images_content_metadata` | Image metadata with presigned download URLs |
| `json_output` | Full structured JSON (legacy/compatibility mode) |

### JSON Mode (structured)
- Full document structure: tables, text, headings all marked
- Tables available as CSV and JSON
- Images marked and extractable
- Rich metadata about each node
- Ideal for custom RAG chunking strategies

### REST API query params for results
- `include_text=true`
- `include_markdown=true`
- `include_items=true`
- `include_json_output=true`

---

## 4. API/SDK for TypeScript

### Installation
```bash
npm install @llamaindex/llama-cloud
# Works with Bun: bun add @llamaindex/llama-cloud
```

### Complete TypeScript Example
```typescript
import LlamaCloud from '@llamaindex/llama-cloud';
import fs from 'fs';

const client = new LlamaCloud({
  apiKey: process.env['LLAMA_CLOUD_API_KEY'],
});

// Step 1: Upload file
const fileObj = await client.files.create({
  file: fs.createReadStream('/path/to/document.pdf'),
  purpose: 'parse',
});

// Step 2: Parse (returns when complete - synchronous wait)
const result = await client.parsing.parse({
  file_id: fileObj.id,
  tier: 'agentic',
  version: 'latest',

  input_options: {},

  output_options: {
    markdown: {
      tables: {
        output_tables_as_markdown: false,
      },
    },
    images_to_save: ['screenshot'],
  },

  processing_options: {
    ignore: {
      ignore_diagonal_text: true,
    },
    ocr_parameters: {
      languages: ['en'],
    },
  },

  expand: ['text', 'markdown', 'items', 'images_content_metadata'],
});

// Access results
console.log(result.markdown.pages[0].markdown);
console.log(result.text.pages[0].text);

// Find tables
for (const page of result.items.pages) {
  for (const item of page.items) {
    if (item.type === 'table') {
      console.log(`Table: ${item.rows.length} rows at ${JSON.stringify(item.bbox)}`);
    }
  }
}

// Download page screenshots
for (const image of result.images_content_metadata.images) {
  if (/^page_(\d+)\.jpg$/.test(image.filename) && image.presigned_url) {
    // Download via presigned URL
    const response = await fetch(image.presigned_url);
    const buffer = await response.arrayBuffer();
    fs.writeFileSync(`./output/${image.filename}`, Buffer.from(buffer));
  }
}
```

### Async Job Creation (for pipeline use)
```typescript
// Non-blocking: create job, poll later
const job = await client.parsing.create({
  tier: 'agentic',
  version: 'latest',
  file_id: fileObj.id,
});

// Poll for result via REST:
// GET https://api.cloud.llamaindex.ai/api/v2/parse/{job.id}/result?include_markdown=true
// Response includes metadata.status: PENDING | SUCCESS | ERROR
```

### REST API (cURL)
```bash
# Create parse job
curl -X 'POST' \
  'https://api.cloud.llamaindex.ai/api/v2/parse' \
  -H 'Accept: application/json' \
  -H 'Content-Type: application/json' \
  -H "Authorization: Bearer $LLAMA_CLOUD_API_KEY" \
  -d '{"tier": "agentic", "version": "latest", "file_id": "..."}'

# Check status & get result
curl -X 'GET' \
  'https://api.cloud.llamaindex.ai/api/v2/parse/<job_id>/result?include_markdown=true' \
  -H 'accept: application/json' \
  -H "Authorization: Bearer $LLAMA_CLOUD_API_KEY"
```

---

## 5. Pricing

### Credit System
- **1,000 credits = $1.25** (i.e., 1 credit = $0.00125)

### Credit Cost Per Page
| Tier | Credits/Page | Cost/Page |
|---|---|---|
| Fast | ~1 credit | ~$0.00125 |
| Cost Effective | ~1 credit | ~$0.00125 |
| Agentic | Higher (undisclosed exact) | Estimated ~5-10 credits |
| Agentic Plus | Highest | Estimated ~10-20+ credits |

*Note: Exact per-page credit costs for agentic tiers are not publicly documented with precision. Their FAQ says "Basic Parsing: as low as 1 credit" and "Layout-aware agentic parsing with LLMs or VLMs: higher credit cost for greater accuracy."*

### Plans

| Plan | Price | Included Credits | PAYG Credits | Users |
|---|---|---|---|---|
| **Free** | $0 | 10K | None | 1 |
| **Starter** | ~$50/mo | 40K | Up to 400K ($500) | 5 |
| **Pro** | ~$500/mo | 400K | Up to 4,000K ($5K) | 10 |
| **Enterprise** | Custom | Custom | Custom + volume discount | Unlimited |

### Plan Limits
| Feature | Free | Starter | Pro | Enterprise |
|---|---|---|---|---|
| Projects | 1 | 1 | 5 | Unlimited |
| Indexes | 5 | 50 | 100 | Unlimited |
| Files in index | 50 | 250 | 1,250 | Unlimited |
| Data Sources | 0 | 50 | 100 | Unlimited |
| Extraction agents | 2 | 5 | 15 | Unlimited |
| VPC Deployment | No | No | No | Yes |

---

## 6. Self-Hosting

**LlamaParse cannot be self-hosted on lower tiers.** It is primarily a cloud SaaS product.

- **SaaS**: Available on all plans (US and EU regions)
- **VPC/Hybrid Deployment**: Enterprise plan only, available on AWS and Azure Marketplaces
- **Data Handling**: Cached data retained only 48 hours, can be turned OFF. Data encrypted in transit and at rest.
- **Compliance**: SOC 2 Type II, GDPR, HIPAA certified

For self-hosting alternatives, you would need to look at Docling, Marker, or PyMuPDF4LLM (all open source, self-hostable).

---

## 7. Performance

### Parsing Tiers (Speed vs Accuracy)

| Tier | Speed | Accuracy | Best For |
|---|---|---|---|
| **Fast** | Fastest | Basic (spatial text only, no markdown) | Quick text extraction |
| **Cost Effective** | Fast | Good | Text-heavy docs with minimal structure |
| **Agentic** | Moderate | High (LLM-powered) | Docs with images/diagrams |
| **Agentic Plus** | Slowest | Maximum fidelity | Complex layouts, tables, visual structure |

### Latency
- No official latency benchmarks published
- `parsing.parse()` is synchronous (blocks until done) - for a typical 10-page PDF, expect seconds to low minutes depending on tier
- `parsing.create()` is async - returns job ID immediately for polling
- Agentic/Agentic Plus tiers involve LLM inference, so expect higher latency (5-30s+ per page depending on complexity)
- Enterprise gets 5x higher rate limits

### Accuracy
- LlamaIndex claims "industry-leading" table extraction
- Uses actual LLM/VLM inference for agentic tiers (not just rule-based)
- No published standardized benchmarks (e.g., no public comparison on DocBench or similar)
- Anecdotal community feedback is generally positive for complex PDFs

### Versioning for Reproducibility
- Tier versions are pinned (e.g., `version: "2026-01-08"`) for deterministic results
- `version: "latest"` gets newest models but may change behavior

---

## 8. Integration with BullMQ Worker Pipeline

### Recommended Architecture

```
┌─────────────┐    ┌──────────────┐    ┌──────────────────┐
│   Upload     │───>│  BullMQ Job  │───>│  Parser Worker   │
│   Endpoint   │    │   Queue      │    │                  │
└─────────────┘    └──────────────┘    │  1. Upload file   │
                                       │  2. Create parse  │
                                       │     job           │
                                       │  3. Poll status   │
                                       │  4. Get results   │
                                       │  5. Store/embed   │
                                       └──────────────────┘
```

### Worker Implementation Pattern
```typescript
import { Worker } from 'bullmq';
import LlamaCloud from '@llamaindex/llama-cloud';
import fs from 'fs';

const client = new LlamaCloud({ apiKey: process.env.LLAMA_CLOUD_API_KEY });

const parserWorker = new Worker('parser', async (job) => {
  const { filePath, documentId } = job.data;

  // 1. Upload to LlamaParse
  await job.updateProgress(10);
  const fileObj = await client.files.create({
    file: fs.createReadStream(filePath),
    purpose: 'parse',
  });

  // 2. Parse (blocking call - SDK handles polling internally)
  await job.updateProgress(30);
  const result = await client.parsing.parse({
    file_id: fileObj.id,
    tier: 'agentic',
    version: 'latest',
    expand: ['markdown', 'items', 'images_content_metadata'],
    output_options: {
      images_to_save: ['screenshot'],
    },
  });

  // 3. Extract markdown pages
  await job.updateProgress(70);
  const pages = result.markdown.pages.map((p, i) => ({
    pageNumber: i + 1,
    markdown: p.markdown,
  }));

  // 4. Extract tables
  const tables = [];
  for (const page of result.items.pages) {
    for (const item of page.items) {
      if (item.type === 'table') {
        tables.push({
          pageNumber: page.page_number,
          rows: item.rows,
          bbox: item.bbox,
        });
      }
    }
  }

  await job.updateProgress(100);
  return { documentId, pages, tables, imageCount: result.images_content_metadata.images.length };
}, {
  connection: { host: 'localhost', port: 6379 },
  concurrency: 5, // Parallel parsing jobs
});
```

### Async Considerations
- **No webhook support**: LlamaParse does NOT support webhook callbacks. You must poll or use the synchronous `parsing.parse()` which blocks until complete.
- The `parsing.parse()` method handles polling internally - it returns a Promise that resolves when parsing is done.
- For BullMQ, the blocking `parse()` call is fine since workers run in separate processes/threads.
- For the non-blocking flow, use `parsing.create()` + poll `GET /api/v2/parse/{job_id}/result`.
- Rate limits apply: Free/Starter/Pro have standard limits; Enterprise gets 5x.

---

## 9. Limitations & Gotchas

1. **Cloud-only** (except Enterprise VPC) - no self-hosting option for most users
2. **No webhook callbacks** - must poll or use blocking SDK call
3. **Credit costs opaque for agentic tiers** - exact per-page costs for agentic/agentic_plus not clearly documented
4. **Latency on agentic tiers** - LLM inference adds significant time per page; not suitable for real-time/sub-second needs
5. **Tier is mandatory in v2** - must specify both `tier` and `version`
6. **48-hour data retention** - cached results expire; must re-parse after that window
7. **SDK migration in progress** - old packages deprecated (May 2026 deadline), new `@llamaindex/llama-cloud` package is canonical
8. **Free tier is limited** - 10K credits, 1 user, 1 project, 50 files in index, no data sources
9. **No streaming** - results are returned all at once after job completes
10. **Version pinning required for production** - `"latest"` version may change parsing behavior between releases
11. **Rate limits** - undisclosed specific numbers for non-Enterprise tiers
12. **Large documents** - no documented max page count, but very large docs may hit timeouts or credit limits

---

## 10. Comparison with Alternatives

| Feature | LlamaParse | Docling (IBM) | Unstructured | Marker | PyMuPDF4LLM |
|---|---|---|---|---|---|
| **Type** | Cloud SaaS (Enterprise: VPC) | Open source (MIT) | Cloud + Open source | Open source (GPL) | Open source |
| **Self-hostable** | Enterprise only | Yes | Yes (both) | Yes | Yes |
| **TS/JS SDK** | Yes (`@llamaindex/llama-cloud`) | No (Python only) | Yes (REST API) | No (Python only) | No (Python only) |
| **OCR** | Built-in (cloud) | Tesseract/EasyOCR | Built-in | Built-in (surya) | Via PyMuPDF |
| **Table extraction** | Excellent (LLM-powered) | Good (DETR-based) | Good | Good | Basic |
| **Image extraction** | Yes (with presigned URLs) | Yes | Yes | Limited | Yes |
| **Multi-modal/VLM** | Yes (agentic tiers) | No | Optional | No | No |
| **PDF quality** | Excellent | Very good | Good | Very good | Good |
| **Speed** | Slow (agentic) to fast | Moderate | Moderate | Fast | Very fast |
| **Cost** | Credits ($0.00125+/page) | Free | Free (OSS) or paid cloud | Free | Free |
| **Formats** | 130+ | ~20 (PDF, DOCX, PPTX, HTML...) | 25+ | PDF only | PDF only |
| **RAG-optimized output** | Yes (markdown, items tree) | Yes (markdown, JSON) | Yes (elements) | Yes (markdown) | Yes (markdown) |
| **Accuracy (complex PDFs)** | Best-in-class | Very good | Good | Good | Basic |

### Recommendation for infex (TypeScript/Bun RAG Platform)

**LlamaParse is the strongest option IF:**
- You accept cloud dependency (or have Enterprise budget for VPC)
- You need best-in-class accuracy for complex documents (tables, charts, mixed layouts)
- You want a native TypeScript SDK that works with Bun
- 130+ format support matters
- You can tolerate the credit-based cost model

**Consider alternatives IF:**
- You need self-hosting on lower budgets -> **Docling** (best OSS alternative, but Python-only)
- You need PDF-only with fast local processing -> **Marker** (Python-only, GPL licensed)
- You need a TypeScript-native pipeline entirely -> Use **LlamaParse** for parsing, or call **Docling/Marker** via a Python microservice
- You need zero external dependencies -> **PyMuPDF4LLM** for basic extraction, augmented with your own VLM calls

### Hybrid Approach (Recommended for infex)
Use LlamaParse as the primary parser (via BullMQ worker as shown above), with a fallback to a self-hosted Docling instance for:
- Cost optimization on simple text-heavy documents (use cost_effective tier or Docling)
- Offline/air-gapped scenarios
- Budget overflow when credits run out

---

## Key Links

- **TS SDK**: https://www.npmjs.com/package/@llamaindex/llama-cloud
- **TS SDK GitHub**: https://github.com/run-llama/llama-cloud-ts
- **Docs**: https://developers.llamaindex.ai/
- **API Reference**: https://developers.api.llamaindex.ai/api/typescript
- **Pricing**: https://www.llamaindex.ai/pricing
- **Dashboard**: https://cloud.llamaindex.ai
- **REST API Base**: `https://api.cloud.llamaindex.ai/api/v2/`
- **MCP Server**: `claude mcp add llama-index-docs --transport http https://developers.llamaindex.ai/mcp`
