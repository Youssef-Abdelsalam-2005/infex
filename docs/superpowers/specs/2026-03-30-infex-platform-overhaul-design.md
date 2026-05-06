# Infex Platform Overhaul — Design Spec

**Date:** 2026-03-30
**Approach:** Sequential — Ingestion → Production Hardening → Frontend Redesign

## Context

Infex is a RAG platform deployed on-prem (Kubernetes) for clients. The primary consumers are voice AI agents via the API — not humans. A single account per deployment is sufficient. The frontend exists for demos and management, not daily use.

Three workstreams, executed in order:

---

## Workstream 1: LiteParse Integration & Ingestion Pipeline

### Goal
Replace the current text-only PDF parsing (`unpdf`) with LiteParse for OCR, layout preservation, and better text extraction. Add VLM-powered image understanding for pages with visual content.

### Current State
- `unpdf` (pdfjs-based): text-only, no OCR, no images, no layout
- `mammoth`: DOCX → raw text, loses all structure
- Markdown parser is a no-op (alias for plaintext read)
- Table detection is heuristic pattern matching on pipes/tabs
- No PPTX/XLSX/HTML support

### Changes

#### Parser Worker
- Replace `unpdf` with LiteParse in the parser worker
- LiteParse is TypeScript-native (MIT license), runs in the same Bun runtime — no sidecar needed
- Gains: OCR via Tesseract.js, spatial layout preservation, better text fidelity
- LiteParse generates page screenshots for pages with visual content (diagrams, charts, images)

#### VLM Image Understanding
- For pages flagged as containing visual content, send page screenshots to a vision-language model via OpenRouter
- VLM generates text descriptions that become searchable chunks with `content_type: 'image_description'`
- This is a new step in the worker pipeline, after parsing and before chunking
- Configurable: can be disabled for text-only deployments to save cost

#### Schema Changes
- Add `content_type` column to `chunks` table: `'text' | 'table' | 'image_description'` (default: `'text'`)
- Add `page_number` column to `chunks` table (nullable integer) for source tracking
- These let search results reference where content came from in the original document

#### Format Support
- PDF: LiteParse (primary improvement)
- DOCX: Keep `mammoth` for now (LiteParse may support DOCX — evaluate during implementation)
- Markdown/plaintext: unchanged
- PPTX/XLSX/HTML: out of scope for this phase

#### What Stays the Same
- Chunking strategies (fixed, recursive, semantic, hierarchical, late)
- Embedder worker
- Question generator worker
- Context enricher worker
- Qdrant hybrid search (BM25 + semantic)
- Redis caching

### Known Limitations
- LiteParse does not do structured table reconstruction — tables come through as spatially-preserved text, not HTML/markdown tables
- Page screenshots, not individual image extraction — VLM describes the full page, not isolated figures
- OCR quality depends on Tesseract.js, which is good but not perfect on low-quality scans

---

## Workstream 2: Production Hardening

### Goal
Bring the platform from ~4/10 to production-ready for on-prem client deployments. Focus on security, reliability, and observability.

### Security Fixes (Critical)

#### Secrets Management
- Remove all hardcoded secrets from K8s manifests (BETTER_AUTH_SECRET, OPENROUTER_API_KEY, S3 creds)
- K8s Secrets populated at deploy time, not committed to git
- Provide a `secrets.yaml.template` with placeholder values and deployment instructions
- Remove auth secret fallback — require `BETTER_AUTH_SECRET` as mandatory env var, crash on startup if missing

#### Input Validation
- Add Zod schemas to all API route handlers:
  - `POST /query`: `{ query: string (min 1, max 10000), top_k: number (1-100, default 10), collection: uuid optional, filters: strict typed object }`
  - `POST /ingest`: validate file size (max 100MB), allowed MIME types, metadata object (max 10KB)
  - `POST /collections`: `{ name: string (min 1, max 255) }`
  - `POST /api-keys`: `{ name: string (min 1, max 100) }`
- Reject requests that don't match schemas with 400 and generic error message

#### Error Response Sanitization
- Never return `error.message` or stack traces to clients
- Return generic error messages: `{ error: "Internal server error", requestId: "..." }`
- Log full error details server-side with request ID for correlation

#### Container Security
- API Dockerfile: add `USER 1001` before CMD (currently runs as root)
- Verify all containers run as non-root

### Reliability

#### Rate Limiting
- Add rate limiting middleware (Hono-compatible)
- Per-route limits:
  - `POST /ingest`: 10 req/min per user
  - `POST /query`: 60 req/min per user
  - `GET /query/stream`: 30 req/min per user
  - All other endpoints: 120 req/min per user
- Use Redis as the rate limit store (already available)
- Return 429 with `Retry-After` header

#### Worker Resilience
- Configure BullMQ with `attempts: 3` and `backoff: { type: 'exponential', delay: 2000 }` on all workers
- Dead letter queue for jobs that fail after all retries
- Job timeout: 5 minutes per worker step (prevents hung jobs)
- Log failed jobs with full context for debugging

#### Database
- Configure postgres connection pooling: `{ max: 20, idleTimeoutMillis: 30000 }`
- Verify all foreign key cascades are correct

#### File Upload
- Enforce max file size at API layer (100MB)
- Validate MIME type against allowed list (PDF, DOCX, MD, TXT)
- Reject oversized metadata payloads

### Observability

#### Structured Logging
- Replace all `console.error`/`console.log` with pino
- JSON-structured output, compatible with K8s log aggregation
- Log levels: error, warn, info, debug
- Every log line includes: timestamp, level, requestId, message, metadata

#### Request ID Tracking
- Generate UUID per request via middleware
- Pass through all log calls and error responses
- Include in worker job metadata for end-to-end tracing

#### Health Endpoints
- `GET /health` — liveness probe (is the process alive?)
- `GET /ready` — readiness probe (can it serve traffic? checks DB + Redis + Qdrant connectivity)
- Wire into K8s liveness/readiness probe configuration

### K8s Hardening

#### Resource Limits
- API: 256Mi request / 512Mi limit memory, 200m request / 500m limit CPU
- Workers: 512Mi request / 1Gi limit memory, 250m request / 750m limit CPU (embedder is heavier)
- Adjust based on Bun runtime memory characteristics

#### Network Policies
- Only API pods can reach PostgreSQL, Redis, Qdrant
- Only worker pods can reach Redis, Qdrant, Ollama/OpenRouter
- Deny all other inter-pod traffic by default

#### Probes
- Liveness: `GET /health` every 30s, failure threshold 3
- Readiness: `GET /ready` every 10s, failure threshold 3
- Startup: `GET /health` with 60s initial delay for cold starts

#### Secrets Template
- `secrets.yaml.template` with instructions for populating at deploy time
- Document required secrets: BETTER_AUTH_SECRET, DATABASE_URL, OPENROUTER_API_KEY, REDIS_URL

### Not Doing
- Multi-tenancy (single account per deployment)
- Billing/usage tracking
- Prometheus/Grafana setup (can add later)
- CSRF protection (API-first, bearer token auth)
- API key expiration/rotation (nice-to-have, not critical for single-tenant)

---

## Workstream 3: Frontend Redesign

### Goal
Redesign every page with a warm, editorial aesthetic inspired by Mosaic. The frontend is for demos — it should look impressive and professional, showcasing the platform's capabilities.

### Design System

#### Color Palette
| Token | Value | Usage |
|-------|-------|-------|
| Cream | #FFFBF5 | Page backgrounds |
| Warm Sand | #F5EDE3 | Cards, surfaces, secondary backgrounds |
| Stone | #E8E0D4 | Borders, dividers |
| Charcoal | #1A1A1A | Primary text |
| Cool Gray | #6B7280 | Secondary text |
| Light Gray | #9CA3AF | Tertiary text, labels |
| Amber | #D97706 | Primary accent, CTAs |
| Deep Amber | #B45309 | Hover/active states |
| Emerald | #059669 | Success states |
| Blue | #2563EB | Processing/info states |
| Destructive | #DC2626 | Error/failed states |

#### Typography
- Primary font: Satoshi (already in use, fits the aesthetic)
- Headings: 700 weight, tight letter-spacing (-0.5px)
- Body: 400/500 weight, 14-16px, line-height 1.6
- Labels: 11px uppercase, letter-spacing 1.5px, light gray
- Monospace: Geist Mono (for code/API docs)

#### Border Radius
- Small elements (buttons, badges, inputs): 4px
- Larger containers (cards, panels, dialogs): 6px
- No bubbly/rounded corners anywhere — sharp, editorial feel

#### Spacing
- Generous whitespace throughout
- Card padding: 24px
- Section gaps: 32-48px
- Page padding: 32-48px

#### Interactions
- Subtle hover states (background shift, not scale/shadow)
- Thin borders, no heavy drop shadows
- Restrained color use — amber only for primary actions

### Pages

#### Login / Signup
- Centered form on cream background
- Warm gradient or image panel on one side (Mosaic-style split layout)
- Minimal fields, amber CTA button
- "Infex" branding with tagline

#### Dashboard (New Page — replaces bare landing)
- Overview stats: documents ingested, chunks indexed, total collections, system status
- Recent activity: last queries, recently processed documents
- Quick actions: upload document, run a search
- This is the first thing demo audiences see — must be visually impressive

#### Search
- Hero of the demo experience
- Clean, prominent search input with amber "Search →" button
- Collection filter pills
- Results displayed as cards with:
  - Source document name and page number
  - Relevance score
  - Content snippet with highlighted matches
  - Content type badge (text, table, image description)
- Latency badge showing query speed

#### Collections
- Card grid (responsive: 1/2/3 columns)
- Each card shows: name, description, document count, chunk count, status badge
- Uppercase "COLLECTION" label above title
- Clean CRUD: create, edit, delete via dialogs
- Warm hover states

#### Collection Detail
- Collection header with name, description, stats
- Document list within the collection
- Upload button for adding documents
- Processing status per document

#### Documents
- Table/list view of all documents across collections
- Columns: name, collection, status, pages, chunks, uploaded date
- Status badges: Ready (emerald), Processing (amber), Failed (destructive)
- Filter/sort capabilities

#### Settings
- API key management
- Clean list of existing keys with creation date
- Create new key dialog
- Copy/delete actions

#### API Docs
- Interactive endpoint documentation
- Clean code blocks for cURL examples
- Endpoint cards with method badges (GET/POST)
- Request/response schema display

#### Sidebar
- Refined navigation matching warm palette
- Cream/sand background instead of current dark sidebar
- Active state: amber left border or background highlight
- Nav items: Dashboard, Search, Collections, Documents, API Docs, Settings
- User section at bottom with sign out
- Collapsible behavior preserved

### Component Updates
- All dialogs (upload, edit, delete): updated to warm palette, 6px radius
- Status badges: softer colors, 4px radius, consistent sizing
- Loading skeletons: warm sand shimmer instead of gray
- Buttons: amber primary, stone-bordered secondary
- Inputs: white background, stone border, 4px radius
- Cards: cream background, stone border, 6px radius, no shadows

### Not Doing
- Dark mode (one polished light theme)
- Mobile/responsive optimization (demos are on large screens)
- Complex interactions (drag-and-drop, real-time WebSocket updates)
- Animations beyond subtle transitions

---

## Implementation Order

1. **Workstream 1: LiteParse + Ingestion** (~3-5 days)
   - Install LiteParse, replace `unpdf` in parser worker
   - Add VLM image understanding step
   - Schema migration for content_type and page_number
   - Test with various document types

2. **Workstream 2: Production Hardening** (~3-5 days)
   - Security fixes (secrets, validation, error sanitization)
   - Reliability (rate limiting, worker retries, DB pooling)
   - Observability (pino logging, health endpoints)
   - K8s manifest updates

3. **Workstream 3: Frontend Redesign** (~5-7 days)
   - Design system (globals.css theme overhaul)
   - Layout + sidebar
   - New dashboard page
   - Search page redesign
   - Collections, documents, settings, API docs, auth pages
   - Component refresh (dialogs, badges, cards)
