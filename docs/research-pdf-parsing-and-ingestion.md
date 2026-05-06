# PDF Parsing & RAG Ingestion Research Report

**Date:** 2026-03-30
**Project:** infex
**Purpose:** Evaluate PDF parsing libraries and identify improvements to the current ingestion pipeline

---

## 1. Current Ingestion Pipeline Analysis

### Architecture Overview

The pipeline is a BullMQ-based worker chain:

```
Ingest Route -> Parser Worker -> Preprocessor Worker -> Chunker Worker
  -> Context Enricher Worker -> Embedder Worker (-> Qdrant)
```

**Key files:**
- `api/src/routes/ingest.ts` - File upload + dedup (SHA-256 hash)
- `api/src/workers/parser.worker.ts` - Dispatches to format-specific parsers
- `api/src/services/parser/pdf.ts` - Uses `unpdf` (pdfjs-based)
- `api/src/services/parser/docx.ts` - Uses `mammoth` (raw text only)
- `api/src/services/parser/text.ts` / `markdown.ts` - Plain file read
- `api/src/services/preprocessor/index.ts` - Segment detection (code, table, list, heading, prose)
- `api/src/services/chunker/index.ts` - 5 strategies: fixed, recursive, semantic, hierarchical, late
- `api/src/workers/context-enricher.worker.ts` - LLM-generated search questions per chunk
- `api/src/workers/embedder.worker.ts` - Dense (OpenAI) + sparse (BM25) vectors -> Qdrant

### Supported Formats

| Format | Parser | Library |
|--------|--------|---------|
| PDF | `unpdf` | pdfjs-based, text extraction only |
| DOCX | `mammoth` | Raw text extraction only |
| Markdown | File read | No special processing |
| Plain text / JSON | File read | Direct UTF-8 read |

### Current Limitations

1. **No image/diagram extraction from PDFs.** `unpdf` only extracts text layers. Charts, diagrams, figures, and screenshots are completely lost.
2. **No OCR capability.** Scanned PDFs or image-based pages produce empty/garbage output.
3. **Primitive table handling.** Tables in PDFs are extracted as raw text without structure. The preprocessor detects pipes/tabs heuristically but does not reconstruct table structure.
4. **No multi-modal content.** The entire pipeline is text-only. No image embeddings, no visual descriptions of figures.
5. **DOCX loses all formatting.** `mammoth.extractRawText()` strips all structure -- headings, lists, tables become flat text.
6. **No PPTX/XLSX/HTML support.** Common document formats are rejected.
7. **Markdown parser is a no-op.** `parseMarkdown` is just an alias for `parseText` -- no AST-aware parsing.
8. **No metadata from non-PDF formats.** Only PDF extracts metadata (title, author, etc.).

---

## 2. PDF Parsing Library Comparison

### LiteParse (LlamaIndex, March 2026)

- **Website:** https://github.com/run-llama/liteparse
- **Language:** TypeScript-native (Node.js), zero Python deps
- **License:** Open source (MIT)
- **How it works:** Uses pdf.js-extract for text + Tesseract.js for OCR. Projects text onto a spatial grid preserving layout.
- **Image extraction:** Generates page-level screenshots; does NOT extract individual images/diagrams
- **Table handling:** Preserves spatial layout of tables (grid projection), but no structured table detection
- **OCR:** Built-in via Tesseract.js (automatic for scanned pages)
- **Output:** Text with spatial layout, page screenshots, bounding boxes
- **Speed:** ~500 pages in 2 seconds on commodity hardware
- **Cost:** Free, open source
- **Best for:** Fast local parsing in Node.js/TS pipelines. Good baseline replacement for unpdf.
- **Limitations:** Complex tables, multi-column layouts, charts, handwritten text all need LlamaParse (cloud) for better results. Very new (March 2026), limited ecosystem.
- **Integration fit:** EXCELLENT for infex -- TypeScript native, same runtime, drop-in replacement potential.

### LlamaParse (LlamaIndex, Cloud)

- **Website:** https://www.llamaindex.ai/llamaparse
- **Type:** Commercial cloud API
- **Formats:** PDF, PPTX, DOCX, XLSX, HTML
- **Image extraction:** Yes -- extracts visual elements into structured formats
- **Table handling:** Excellent -- recognizes embedded tables, converts to structured markdown
- **OCR:** Yes (cloud-based)
- **Output:** Markdown with structure (headers, tables, images), JSON
- **Speed:** ~6 seconds regardless of document size
- **Cost:** Free tier 1000 pages/day. Paid: 0.3c/page standard, 7.5c/page premium mode. 10k free credits/month.
- **Best for:** Complex PDFs with mixed content (tables, charts, forms)
- **Limitations:** Cloud-only (data leaves your infra), latency for real-time, cost scales with volume
- **Integration fit:** Good as premium tier alongside local parsing.

### Docling (IBM, Open Source)

- **Website:** https://github.com/docling-project/docling
- **Language:** Python
- **License:** MIT
- **Formats:** PDF, DOCX, PPTX, XLSX, HTML, images, audio, LaTeX
- **Image extraction:** Yes -- extracts and classifies images (chart types, diagram types)
- **Table handling:** Best-in-class -- 97.9% accuracy using TableFormer model. Captures rows, columns, multi-level headers.
- **OCR:** Yes (built-in)
- **Output:** Markdown, HTML, JSON (lossless), DocTags
- **Speed:** Moderate (ML model inference required)
- **Cost:** Free, open source
- **Best for:** Highest accuracy on complex documents with tables and structured content
- **Limitations:** Python-only (would need a sidecar service or subprocess). GPU recommended for best performance. Heavier dependency footprint.
- **Integration fit:** Would require a Python microservice alongside the Node.js API. Best accuracy option.

### Unstructured.io

- **Website:** https://github.com/Unstructured-IO/unstructured
- **Language:** Python (OSS), also has hosted API
- **License:** Apache 2.0 (OSS), commercial (platform)
- **Formats:** 64+ file types
- **Image extraction:** Yes
- **Table handling:** Good for simple tables; struggles with complex structures
- **OCR:** Strong OCR capabilities
- **Output:** Structured elements (Title, NarrativeText, Table, Image, etc.)
- **Speed:** Slowest of the group
- **Strategies:** Fast, Hi-Res, VLM, Auto modes
- **Cost:** OSS free; Platform is pay-per-page
- **Benchmark scores:** Content fidelity 0.917, table extraction 0.844, lowest hallucination rate (0.027 tokens added)
- **Best for:** Enterprise pipelines needing broad format support and compliance (SOC2, HIPAA, GDPR)
- **Limitations:** Slow, Python-only OSS, platform pricing unclear. Overkill for smaller deployments.
- **Integration fit:** Moderate. Heavy for the project's needs but strongest enterprise option.

### PyMuPDF4LLM

- **Website:** https://github.com/pymupdf/RAG
- **Language:** Python
- **License:** AGPL (PyMuPDF) -- **important licensing concern for commercial use**
- **Image extraction:** Yes (images and vector graphics)
- **Table handling:** Good -- integrated table-to-markdown conversion
- **OCR:** Automatic detection of pages needing OCR, multiple engine support
- **Output:** Markdown, JSON, TXT; direct LlamaIndex/LangChain integration
- **Speed:** Extremely fast -- milliseconds per page (up to 250x cheaper than alternatives)
- **Cost:** Free (but AGPL license)
- **Best for:** Fast, local PDF processing with good quality
- **Limitations:** AGPL license may be problematic. Python-only.
- **Integration fit:** Fast but AGPL licensing is a concern. Would need Python sidecar.

### Marker (Datalab)

- **Website:** https://github.com/datalab-to/marker
- **Language:** Python
- **License:** GPL (code), modified Open Rail-M (model weights -- free for research/startups < $2M)
- **Formats:** PDF, DOCX, PPTX, images
- **Image extraction:** Yes
- **Table handling:** Good, improved with `--use_llm` flag for cross-page tables
- **OCR:** Uses Surya OCR (19k GitHub stars)
- **Output:** Markdown, JSON
- **Speed:** Fast
- **Cost:** Free for qualifying use; commercial license needed for larger companies
- **Best for:** High-quality PDF-to-markdown conversion
- **Limitations:** GPL license. Requires GPU for best performance.
- **Integration fit:** License restrictions and Python-only make it a harder fit.

### MinerU (OpenDataLab)

- **Website:** https://github.com/opendatalab/MinerU
- **Language:** Python
- **Formats:** PDF, images
- **Image extraction:** Extracts images with descriptions, titles, footnotes
- **Table handling:** Converts to HTML format with auto-recognition
- **Formula support:** Auto-converts to LaTeX
- **Output:** Markdown, JSON
- **Best for:** Academic papers and complex reports
- **Limitations:** Python-only, heavy ML dependencies

---

## 3. Comparison Matrix

| Feature | unpdf (current) | LiteParse | LlamaParse | Docling | Unstructured | PyMuPDF4LLM |
|---------|-----------------|-----------|------------|---------|--------------|-------------|
| Language | TS/JS | TS/JS | Cloud API | Python | Python | Python |
| Image extraction | No | Screenshots | Yes | Yes + classify | Yes | Yes |
| Table accuracy | Poor | Spatial | Good | 97.9% | 84.4% | Good |
| OCR | No | Tesseract.js | Yes | Yes | Yes | Yes |
| Speed | Fast | Very fast | ~6s | Moderate | Slow | Very fast |
| Cost | Free | Free | 0.3-7.5c/pg | Free | Free/Paid | Free (AGPL) |
| Multimodal | No | Screenshots | Yes | Yes | Yes | Partial |
| TS native | Yes | Yes | REST API | No | No | No |
| License | MIT | MIT | Commercial | MIT | Apache/Comm | AGPL |

---

## 4. Recommendations

### Recommended Architecture: Tiered Parsing Strategy

#### Tier 1: LiteParse as Default Parser (Immediate)

**Why:** TypeScript-native, MIT license, drop-in replacement for `unpdf`, adds OCR and spatial layout preservation. Released March 2026 by LlamaIndex team.

**What it solves:**
- OCR for scanned PDFs (Tesseract.js built-in)
- Better layout preservation than raw text extraction
- Page screenshots for multimodal pipelines
- Same Node.js runtime, no sidecar needed

**Implementation effort:** Low. Replace `unpdf` calls in `api/src/services/parser/pdf.ts`.

#### Tier 2: Docling as Advanced Parser (Medium-term)

**Why:** Best-in-class table extraction (97.9%), image classification, broadest format support, MIT license, free.

**What it solves:**
- Structured table extraction
- Image/diagram extraction and classification
- PPTX, XLSX, HTML, LaTeX support
- Rich metadata preservation

**Implementation approach:** Deploy as a Python sidecar microservice. The parser worker calls Docling via HTTP/gRPC for complex documents. Use a complexity heuristic to route simple text-heavy PDFs through LiteParse (fast) and complex PDFs through Docling (accurate).

**Implementation effort:** Medium. Requires a new Python service, Docker container, and routing logic.

#### Tier 3: LlamaParse for Premium Processing (Optional)

**Why:** Best cloud option for extremely complex documents. Can be offered as a premium feature.

**What it solves:**
- Edge cases that local parsers miss
- Cross-page table merging
- Form extraction
- Dense multi-column layouts

**Implementation approach:** API integration as fallback or user-selectable option.

### Pipeline Enhancements Needed

1. **Multimodal chunk support:** Extend the `Chunk` type to include image references, not just text. Store extracted images in object storage with chunk associations.

2. **Image description generation:** When Docling extracts images/diagrams, use a VLM (e.g., GPT-4o, Gemini) to generate text descriptions. Embed these descriptions alongside text chunks.

3. **Structured table preservation:** Instead of flattening tables to text, preserve them as HTML or markdown tables in chunks. This dramatically improves retrieval accuracy for tabular data.

4. **Format-aware chunking:** The chunker currently operates on flat text. It should receive structured segments (prose, table, code, image-description) and chunk them with awareness of boundaries.

5. **Metadata propagation:** Carry page numbers, section headings, and content types through the entire pipeline into Qdrant payloads. This enables filtered retrieval.

6. **DOCX improvement:** Replace `mammoth.extractRawText()` with `mammoth.convertToMarkdown()` or route through Docling for structure-preserving extraction.

### Production RAG Best Practices

1. **Hybrid parsing strategy:** Use fast local parsing for most documents, route complex ones to ML-based parsers. Detect complexity via page count, file size, and initial parse quality score.

2. **Quality feedback loop:** Track retrieval failures and re-parse source documents with higher-quality parsers when chunks produce poor answers.

3. **Chunk overlap with context:** Current enricher adds surrounding context -- good. Also consider parent-child chunk relationships (small chunks for retrieval, large chunks for context).

4. **Multi-vector representation:** Already using dense + sparse (BM25) -- excellent. Consider adding ColBERT-style late interaction for better precision on technical content.

5. **Visual element indexing:** For documents with important diagrams, generate both text descriptions AND store image embeddings (CLIP/SigLIP) for visual similarity search.

---

## 5. Priority Roadmap

| Priority | Action | Effort | Impact |
|----------|--------|--------|--------|
| P0 | Replace `unpdf` with LiteParse | 1-2 days | OCR, layout preservation, page screenshots |
| P0 | Fix DOCX parser (use mammoth HTML mode) | 0.5 day | Preserve headings/tables in DOCX |
| P1 | Add Docling sidecar service | 1 week | Best-in-class tables, images, multi-format |
| P1 | Extend chunk model for images | 2-3 days | Enable multimodal storage |
| P1 | Add VLM image descriptions | 2-3 days | Make diagrams searchable |
| P2 | Smart routing (LiteParse vs Docling) | 2-3 days | Optimize speed vs accuracy |
| P2 | Structured table chunks | 2-3 days | Better table retrieval |
| P3 | LlamaParse integration (optional premium) | 1-2 days | Edge case coverage |
| P3 | Visual embedding (CLIP) | 1 week | Image similarity search |

---

## Sources

- [LiteParse - LlamaIndex Blog](https://www.llamaindex.ai/blog/liteparse-local-document-parsing-for-ai-agents)
- [LiteParse GitHub](https://github.com/run-llama/liteparse)
- [LiteParse MarkTechPost Announcement](https://www.marktechpost.com/2026/03/19/llamaindex-releases-liteparse-a-cli-and-typescript-native-library-for-spatial-pdf-parsing-in-ai-agent-workflows/)
- [LlamaParse Features](https://www.llamaindex.ai/llamaparse)
- [LlamaParse Pricing](https://www.llamaindex.ai/pricing)
- [Docling GitHub](https://github.com/docling-project/docling)
- [Docling Documentation](https://docling-project.github.io/docling/)
- [IBM Docling Blog](https://research.ibm.com/blog/docling-generative-AI)
- [Unstructured GitHub](https://github.com/Unstructured-IO/unstructured)
- [Unstructured Benchmark Results](https://unstructured.io/blog/unstructured-leads-in-document-parsing-quality-benchmarks-tell-the-full-story)
- [PyMuPDF4LLM Documentation](https://pymupdf.readthedocs.io/en/latest/pymupdf4llm/)
- [Marker GitHub](https://github.com/datalab-to/marker)
- [MinerU GitHub](https://github.com/opendatalab/MinerU)
- [PDF Extraction Benchmark 2025 (Procycons)](https://procycons.com/en/blogs/pdf-data-extraction-benchmark/)
- [Docling vs LlamaParse vs Unstructured Comparison](https://boringbot.substack.com/p/pdf-table-extraction-showdown-docling)
- [5 Best Document Parsers 2026](https://www.f22labs.com/blogs/5-best-document-parsers-in-2025-tested/)
- [Best Way to Parse Complex PDFs for RAG](https://www.instill-ai.com/blog/the-best-way-to-parse-complex-pdfs-for-rag-hybrid-multimodal-parsing)
- [Open RAG Benchmark (Vectara)](https://www.vectara.com/blog/open-rag-benchmark-a-new-frontier-for-multimodal-pdf-understanding-in-rag)
