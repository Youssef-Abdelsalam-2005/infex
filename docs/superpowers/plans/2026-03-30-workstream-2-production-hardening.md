# Workstream 2: Production Hardening

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Harden the Infex platform for on-prem K8s deployments — fix critical security gaps, add input validation, rate limiting, worker resilience, structured logging, and health endpoints.

**Architecture:** Security-first approach: remove hardcoded secrets, validate all inputs with Zod, sanitize error responses. Add Redis-backed rate limiting as Hono middleware. Configure BullMQ retry/DLQ on all workers. Replace console.log with pino structured logging. Add /health and /ready endpoints wired to K8s probes.

**Tech Stack:** Zod (validation), pino (logging), Hono middleware (rate limiting), BullMQ (retry config), K8s manifests

---

## File Structure

| Action | Path | Responsibility |
|--------|------|---------------|
| Create | `api/src/middleware/rate-limit.ts` | Redis-backed rate limiting middleware |
| Create | `api/src/middleware/request-id.ts` | Request ID generation middleware |
| Create | `api/src/middleware/error-handler.ts` | Global error handler, sanitized responses |
| Create | `api/src/middleware/validate.ts` | Zod validation middleware |
| Create | `api/src/lib/logger.ts` | Pino logger configuration |
| Create | `api/src/routes/health.ts` | Health and readiness endpoints |
| Modify | `api/src/index.ts` | Wire middleware, health routes |
| Modify | `api/src/routes/query.ts` | Add Zod validation |
| Modify | `api/src/routes/ingest.ts` | Add file size/type validation |
| Modify | `api/src/routes/collections.ts` | Add Zod validation |
| Modify | `api/src/routes/api-keys.ts` | Add Zod validation |
| Modify | `api/src/lib/auth.ts` | Remove secret fallback |
| Modify | `api/src/lib/queue.ts` | Add retry config, DLQ |
| Modify | `api/src/db/index.ts` | Add connection pooling |
| Modify | `api/Dockerfile` | Run as non-root user |
| Modify | `k8s/base/02-secrets.yaml` | Replace with template |
| Modify | `k8s/production/20-api.yaml` | Update probes, resource limits |
| Modify | `k8s/production/40-networkpolicy.yaml` | Tighten policies |
| Create | `api/tests/middleware/rate-limit.test.ts` | Rate limiter tests |
| Create | `api/tests/middleware/validate.test.ts` | Validation tests |
| Create | `api/tests/routes/health.test.ts` | Health endpoint tests |

---

### Task 1: Install Dependencies

**Files:**
- Modify: `api/package.json`

- [ ] **Step 1: Install pino and zod**

```bash
cd /home/yxa/Work/uni/infex/api
bun add pino zod
```

- [ ] **Step 2: Commit**

```bash
git add api/package.json api/bun.lockb
git commit -m "deps: add pino and zod for logging and validation"
```

---

### Task 2: Structured Logger

**Files:**
- Create: `api/src/lib/logger.ts`

- [ ] **Step 1: Create the logger module**

```typescript
// api/src/lib/logger.ts
import pino from 'pino';

export const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  formatters: {
    level(label) {
      return { level: label };
    },
  },
  timestamp: pino.stdTimeFunctions.isoTime,
});

export function createChildLogger(context: Record<string, unknown>) {
  return logger.child(context);
}
```

- [ ] **Step 2: Commit**

```bash
git add api/src/lib/logger.ts
git commit -m "feat: add pino structured logger"
```

---

### Task 3: Request ID Middleware

**Files:**
- Create: `api/src/middleware/request-id.ts`

- [ ] **Step 1: Create request ID middleware**

```typescript
// api/src/middleware/request-id.ts
import type { MiddlewareHandler } from 'hono';
import { randomUUID } from 'crypto';

export const requestId: MiddlewareHandler = async (c, next) => {
  const id = c.req.header('x-request-id') || randomUUID();
  c.set('requestId', id);
  c.header('x-request-id', id);
  await next();
};
```

- [ ] **Step 2: Commit**

```bash
git add api/src/middleware/request-id.ts
git commit -m "feat: add request ID middleware"
```

---

### Task 4: Global Error Handler

**Files:**
- Create: `api/src/middleware/error-handler.ts`

- [ ] **Step 1: Create error handler that sanitizes responses**

```typescript
// api/src/middleware/error-handler.ts
import type { ErrorHandler } from 'hono';
import { logger } from '../lib/logger';

export const errorHandler: ErrorHandler = (err, c) => {
  const requestId = c.get('requestId') || 'unknown';

  logger.error({
    requestId,
    error: err.message,
    stack: err.stack,
    path: c.req.path,
    method: c.req.method,
  });

  // Never expose internal error details to clients
  return c.json(
    {
      error: 'Internal server error',
      requestId,
    },
    500
  );
};
```

- [ ] **Step 2: Commit**

```bash
git add api/src/middleware/error-handler.ts
git commit -m "feat: add global error handler with sanitized responses"
```

---

### Task 5: Zod Validation Middleware

**Files:**
- Create: `api/src/middleware/validate.ts`
- Test: `api/tests/middleware/validate.test.ts`

- [ ] **Step 1: Write the failing test**

```typescript
// api/tests/middleware/validate.test.ts
import { describe, it, expect } from 'bun:test';
import { Hono } from 'hono';
import { z } from 'zod';
import { validateBody } from '../../src/middleware/validate';

describe('validateBody', () => {
  const schema = z.object({
    name: z.string().min(1).max(100),
    count: z.number().int().positive().optional(),
  });

  const app = new Hono();
  app.post('/test', validateBody(schema), (c) => c.json({ ok: true }));

  it('passes valid body through', async () => {
    const res = await app.request('/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'hello', count: 5 }),
    });
    expect(res.status).toBe(200);
  });

  it('rejects invalid body with 400', async () => {
    const res = await app.request('/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: '', count: -1 }),
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe('Validation error');
  });

  it('rejects missing body with 400', async () => {
    const res = await app.request('/test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(400);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd /home/yxa/Work/uni/infex/api
bun test tests/middleware/validate.test.ts
```

Expected: FAIL — module not found.

- [ ] **Step 3: Implement validation middleware**

```typescript
// api/src/middleware/validate.ts
import type { MiddlewareHandler } from 'hono';
import type { z } from 'zod';

export function validateBody<T extends z.ZodType>(schema: T): MiddlewareHandler {
  return async (c, next) => {
    const body = await c.req.json().catch(() => null);

    if (body === null) {
      return c.json({ error: 'Validation error', details: 'Invalid JSON body' }, 400);
    }

    const result = schema.safeParse(body);

    if (!result.success) {
      return c.json(
        {
          error: 'Validation error',
          details: result.error.issues.map((i) => ({
            path: i.path.join('.'),
            message: i.message,
          })),
        },
        400
      );
    }

    c.set('validatedBody', result.data);
    await next();
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

```bash
cd /home/yxa/Work/uni/infex/api
bun test tests/middleware/validate.test.ts
```

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add api/src/middleware/validate.ts api/tests/middleware/validate.test.ts
git commit -m "feat: add Zod validation middleware"
```

---

### Task 6: Rate Limiting Middleware

**Files:**
- Create: `api/src/middleware/rate-limit.ts`
- Test: `api/tests/middleware/rate-limit.test.ts`

- [ ] **Step 1: Write the failing test**

```typescript
// api/tests/middleware/rate-limit.test.ts
import { describe, it, expect } from 'bun:test';
import { Hono } from 'hono';
import { rateLimit } from '../../src/middleware/rate-limit';

describe('rateLimit', () => {
  it('allows requests under the limit', async () => {
    const app = new Hono();
    // Use in-memory store for testing (no Redis dependency)
    app.use('*', rateLimit({ max: 5, windowMs: 60000, store: 'memory' }));
    app.get('/test', (c) => c.json({ ok: true }));

    const res = await app.request('/test');
    expect(res.status).toBe(200);
  });

  it('blocks requests over the limit with 429', async () => {
    const app = new Hono();
    app.use('*', rateLimit({ max: 2, windowMs: 60000, store: 'memory' }));
    app.get('/test', (c) => c.json({ ok: true }));

    await app.request('/test');
    await app.request('/test');
    const res = await app.request('/test');
    expect(res.status).toBe(429);

    const body = await res.json();
    expect(body.error).toContain('Too many requests');
  });

  it('includes Retry-After header on 429', async () => {
    const app = new Hono();
    app.use('*', rateLimit({ max: 1, windowMs: 60000, store: 'memory' }));
    app.get('/test', (c) => c.json({ ok: true }));

    await app.request('/test');
    const res = await app.request('/test');
    expect(res.headers.get('Retry-After')).toBeTruthy();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd /home/yxa/Work/uni/infex/api
bun test tests/middleware/rate-limit.test.ts
```

Expected: FAIL — module not found.

- [ ] **Step 3: Implement rate limiting middleware**

```typescript
// api/src/middleware/rate-limit.ts
import type { MiddlewareHandler } from 'hono';
import { Redis } from 'ioredis';

interface RateLimitOptions {
  /** Max requests per window */
  max: number;
  /** Window size in milliseconds */
  windowMs: number;
  /** 'redis' for production, 'memory' for testing */
  store?: 'redis' | 'memory';
  /** Key prefix for Redis */
  prefix?: string;
}

// In-memory store for testing
const memoryStore = new Map<string, { count: number; resetAt: number }>();

async function checkMemoryLimit(key: string, max: number, windowMs: number) {
  const now = Date.now();
  const entry = memoryStore.get(key);

  if (!entry || now > entry.resetAt) {
    memoryStore.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, remaining: max - 1, resetAt: now + windowMs };
  }

  entry.count++;
  if (entry.count > max) {
    return { allowed: false, remaining: 0, resetAt: entry.resetAt };
  }

  return { allowed: true, remaining: max - entry.count, resetAt: entry.resetAt };
}

async function checkRedisLimit(
  redis: Redis,
  key: string,
  max: number,
  windowMs: number
) {
  const now = Date.now();
  const windowKey = `${key}:${Math.floor(now / windowMs)}`;

  const count = await redis.incr(windowKey);
  if (count === 1) {
    await redis.pexpire(windowKey, windowMs);
  }

  const remaining = Math.max(0, max - count);
  const resetAt = (Math.floor(now / windowMs) + 1) * windowMs;

  return { allowed: count <= max, remaining, resetAt };
}

export function rateLimit(options: RateLimitOptions): MiddlewareHandler {
  const { max, windowMs, store = 'redis', prefix = 'rl' } = options;
  let redis: Redis | null = null;

  if (store === 'redis') {
    redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
      maxRetriesPerRequest: 1,
      lazyConnect: true,
    });
  }

  return async (c, next) => {
    // Use user ID if authenticated, otherwise IP
    const userId = c.get('user')?.id;
    const identifier = userId || c.req.header('x-forwarded-for') || 'anonymous';
    const key = `${prefix}:${c.req.path}:${identifier}`;

    const result =
      store === 'memory'
        ? await checkMemoryLimit(key, max, windowMs)
        : await checkRedisLimit(redis!, key, max, windowMs);

    c.header('X-RateLimit-Limit', max.toString());
    c.header('X-RateLimit-Remaining', result.remaining.toString());

    if (!result.allowed) {
      const retryAfter = Math.ceil((result.resetAt - Date.now()) / 1000);
      c.header('Retry-After', retryAfter.toString());
      return c.json({ error: 'Too many requests. Please try again later.' }, 429);
    }

    await next();
  };
}
```

- [ ] **Step 4: Run test to verify it passes**

```bash
cd /home/yxa/Work/uni/infex/api
bun test tests/middleware/rate-limit.test.ts
```

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add api/src/middleware/rate-limit.ts api/tests/middleware/rate-limit.test.ts
git commit -m "feat: add Redis-backed rate limiting middleware"
```

---

### Task 7: Health Endpoints

**Files:**
- Create: `api/src/routes/health.ts`
- Test: `api/tests/routes/health.test.ts`

- [ ] **Step 1: Write the failing test**

```typescript
// api/tests/routes/health.test.ts
import { describe, it, expect } from 'bun:test';
import { Hono } from 'hono';
import { healthRoutes } from '../../src/routes/health';

describe('health endpoints', () => {
  const app = new Hono();
  app.route('/', healthRoutes);

  it('GET /health returns 200', async () => {
    const res = await app.request('/health');
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe('ok');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

```bash
cd /home/yxa/Work/uni/infex/api
bun test tests/routes/health.test.ts
```

Expected: FAIL

- [ ] **Step 3: Implement health endpoints**

```typescript
// api/src/routes/health.ts
import { Hono } from 'hono';
import { db } from '../db';
import { sql } from 'drizzle-orm';
import { logger } from '../lib/logger';

export const healthRoutes = new Hono();

// Liveness — is the process alive?
healthRoutes.get('/health', (c) => {
  return c.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Readiness — can it serve traffic?
healthRoutes.get('/ready', async (c) => {
  const checks: Record<string, 'ok' | 'fail'> = {};

  // Check PostgreSQL
  try {
    await db.execute(sql`SELECT 1`);
    checks.database = 'ok';
  } catch (e) {
    checks.database = 'fail';
    logger.error({ check: 'database', error: (e as Error).message });
  }

  // Check Redis
  try {
    const { Redis } = await import('ioredis');
    const redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
      connectTimeout: 2000,
      maxRetriesPerRequest: 1,
    });
    await redis.ping();
    await redis.quit();
    checks.redis = 'ok';
  } catch (e) {
    checks.redis = 'fail';
    logger.error({ check: 'redis', error: (e as Error).message });
  }

  // Check Qdrant
  try {
    const qdrantUrl = process.env.QDRANT_URL || 'http://localhost:6333';
    const res = await fetch(`${qdrantUrl}/healthz`, { signal: AbortSignal.timeout(2000) });
    checks.qdrant = res.ok ? 'ok' : 'fail';
  } catch (e) {
    checks.qdrant = 'fail';
    logger.error({ check: 'qdrant', error: (e as Error).message });
  }

  const allOk = Object.values(checks).every((v) => v === 'ok');

  return c.json(
    { status: allOk ? 'ready' : 'degraded', checks, timestamp: new Date().toISOString() },
    allOk ? 200 : 503
  );
});
```

- [ ] **Step 4: Run test to verify it passes**

```bash
cd /home/yxa/Work/uni/infex/api
bun test tests/routes/health.test.ts
```

Expected: PASS (at least /health — /ready may need a running DB)

- [ ] **Step 5: Commit**

```bash
git add api/src/routes/health.ts api/tests/routes/health.test.ts
git commit -m "feat: add /health and /ready endpoints for K8s probes"
```

---

### Task 8: Add Validation Schemas to All Routes

**Files:**
- Modify: `api/src/routes/query.ts`
- Modify: `api/src/routes/collections.ts`
- Modify: `api/src/routes/api-keys.ts`
- Modify: `api/src/routes/ingest.ts`

- [ ] **Step 1: Add Zod schema to query route**

In `api/src/routes/query.ts`, add at the top:

```typescript
import { z } from 'zod';
import { validateBody } from '../middleware/validate';

const querySchema = z.object({
  query: z.string().min(1).max(10000),
  top_k: z.number().int().min(1).max(100).default(10),
  collection: z.string().uuid().optional(),
  filters: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
});
```

Add `validateBody(querySchema)` as middleware to the POST /query handler.

- [ ] **Step 2: Add Zod schema to collections route**

In `api/src/routes/collections.ts`:

```typescript
import { z } from 'zod';
import { validateBody } from '../middleware/validate';

const createCollectionSchema = z.object({
  name: z.string().min(1).max(255),
  description: z.string().max(1000).optional(),
});

const updateCollectionSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  description: z.string().max(1000).optional(),
});
```

Add `validateBody(createCollectionSchema)` to POST and `validateBody(updateCollectionSchema)` to PUT/PATCH.

- [ ] **Step 3: Add Zod schema to api-keys route**

In `api/src/routes/api-keys.ts`:

```typescript
import { z } from 'zod';
import { validateBody } from '../middleware/validate';

const createApiKeySchema = z.object({
  name: z.string().min(1).max(100),
});
```

Add `validateBody(createApiKeySchema)` to POST handler.

- [ ] **Step 4: Add file validation to ingest route**

In `api/src/routes/ingest.ts`, add size and MIME type checks:

```typescript
const MAX_FILE_SIZE = 100 * 1024 * 1024; // 100MB
const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/markdown',
  'text/plain',
];

// In the handler, before saving the file:
if (file.size > MAX_FILE_SIZE) {
  return c.json({ error: `File too large. Maximum size is 100MB.` }, 400);
}
if (!ALLOWED_MIME_TYPES.includes(file.type)) {
  return c.json({ error: `Unsupported file type: ${file.type}` }, 400);
}
```

- [ ] **Step 5: Commit**

```bash
git add api/src/routes/query.ts api/src/routes/collections.ts api/src/routes/api-keys.ts api/src/routes/ingest.ts
git commit -m "feat: add Zod input validation to all API routes"
```

---

### Task 9: Remove Auth Secret Fallback

**Files:**
- Modify: `api/src/lib/auth.ts`

- [ ] **Step 1: Make BETTER_AUTH_SECRET mandatory**

In `api/src/lib/auth.ts`, replace:

```typescript
secret: process.env.BETTER_AUTH_SECRET || 'infex-dev-secret-change-in-production',
```

with:

```typescript
secret: (() => {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) {
    throw new Error('BETTER_AUTH_SECRET environment variable is required');
  }
  return secret;
})(),
```

- [ ] **Step 2: Commit**

```bash
git add api/src/lib/auth.ts
git commit -m "security: require BETTER_AUTH_SECRET env var, remove weak fallback"
```

---

### Task 10: Wire All Middleware into Hono App

**Files:**
- Modify: `api/src/index.ts`

- [ ] **Step 1: Import and register middleware**

In `api/src/index.ts`, add the middleware in this order (before routes):

```typescript
import { requestId } from './middleware/request-id';
import { errorHandler } from './middleware/error-handler';
import { rateLimit } from './middleware/rate-limit';
import { healthRoutes } from './routes/health';
import { logger } from './lib/logger';

// Error handler
app.onError(errorHandler);

// Request ID (all routes)
app.use('*', requestId);

// Request logging
app.use('*', async (c, next) => {
  const start = Date.now();
  await next();
  logger.info({
    requestId: c.get('requestId'),
    method: c.req.method,
    path: c.req.path,
    status: c.res.status,
    duration: Date.now() - start,
  });
});

// Health routes (before auth, before rate limiting)
app.route('/', healthRoutes);

// Rate limiting (after health, before auth-protected routes)
app.use('/api/v1/ingest', rateLimit({ max: 10, windowMs: 60000 }));
app.use('/api/v1/query', rateLimit({ max: 60, windowMs: 60000 }));
app.use('/api/v1/*', rateLimit({ max: 120, windowMs: 60000 }));
```

- [ ] **Step 2: Replace console.log/console.error across the codebase**

Search and replace in all route handlers and workers:

```bash
cd /home/yxa/Work/uni/infex/api
grep -rn 'console\.\(log\|error\|warn\)' src/ --include='*.ts' | head -20
```

Replace each `console.log(...)` with `logger.info(...)`, `console.error(...)` with `logger.error(...)`, and `console.warn(...)` with `logger.warn(...)`. Import `logger` from `'../lib/logger'` in each file.

- [ ] **Step 3: Commit**

```bash
git add api/src/
git commit -m "feat: wire middleware (request ID, error handler, rate limiting, logging)"
```

---

### Task 11: Worker Retry Logic and Dead Letter Queue

**Files:**
- Modify: `api/src/lib/queue.ts`

- [ ] **Step 1: Update createWorker to include retry config**

In `api/src/lib/queue.ts`, update the `createWorker` function:

```typescript
export function createWorker(name: string, processor: any) {
  return new Worker(name, processor, {
    connection,
    concurrency: 5,
    defaultJobOptions: {
      attempts: 3,
      backoff: {
        type: 'exponential',
        delay: 2000,
      },
      removeOnComplete: { count: 1000 },
      removeOnFail: false, // Keep failed jobs for inspection
    },
  });
}
```

- [ ] **Step 2: Add a DLQ queue and failed job handler**

```typescript
export const dlq = new Queue('dead-letter', { connection });

// Add to each worker after creation, in startWorkers():
// worker.on('failed', async (job, err) => { ... })
```

In `api/src/workers/index.ts`, after each `createWorker` call:

```typescript
import { logger } from '../lib/logger';
import { dlq } from '../lib/queue';

export function startWorkers() {
  const workers = [
    createWorker('parser', parserProcessor),
    createWorker('preprocessor', preprocessorProcessor),
    createWorker('chunker', chunkerProcessor),
    createWorker('context-enricher', contextEnricherProcessor),
    createWorker('embedder', embedderProcessor),
    createWorker('vlm', vlmProcessor),
  ];

  for (const worker of workers) {
    worker.on('failed', async (job, err) => {
      if (job && job.attemptsMade >= (job.opts.attempts || 3)) {
        logger.error({
          worker: worker.name,
          jobId: job.id,
          data: job.data,
          error: err.message,
          attempts: job.attemptsMade,
        }, 'Job moved to DLQ after all retries exhausted');

        await dlq.add('failed-job', {
          originalQueue: worker.name,
          jobId: job.id,
          data: job.data,
          error: err.message,
          failedAt: new Date().toISOString(),
        });
      }
    });
  }
}
```

- [ ] **Step 3: Commit**

```bash
git add api/src/lib/queue.ts api/src/workers/index.ts
git commit -m "feat: add worker retry logic (3 attempts, exponential backoff) and DLQ"
```

---

### Task 12: Database Connection Pooling

**Files:**
- Modify: `api/src/db/index.ts`

- [ ] **Step 1: Add connection pooling config**

In `api/src/db/index.ts`, update the postgres client configuration:

```typescript
import postgres from 'postgres';
import { drizzle } from 'drizzle-orm/postgres-js';

const client = postgres(process.env.DATABASE_URL!, {
  max: 20,
  idle_timeout: 30,
  connect_timeout: 10,
});

export const db = drizzle(client);
```

- [ ] **Step 2: Commit**

```bash
git add api/src/db/index.ts
git commit -m "feat: configure postgres connection pooling (max 20)"
```

---

### Task 13: API Dockerfile — Run as Non-Root

**Files:**
- Modify: `api/Dockerfile`

- [ ] **Step 1: Add non-root user to Dockerfile**

Add before the `CMD` line in `api/Dockerfile`:

```dockerfile
# Create non-root user
RUN addgroup --system --gid 1001 appgroup && \
    adduser --system --uid 1001 --ingroup appgroup appuser

# Ensure uploads directory exists and is writable
RUN mkdir -p /app/uploads && chown -R appuser:appgroup /app/uploads

USER appuser
```

- [ ] **Step 2: Commit**

```bash
git add api/Dockerfile
git commit -m "security: run API container as non-root user"
```

---

### Task 14: K8s Secrets Template

**Files:**
- Modify: `k8s/base/02-secrets.yaml`

- [ ] **Step 1: Replace hardcoded secrets with template**

Rename the current file and create a template:

```bash
mv /home/yxa/Work/uni/infex/k8s/base/02-secrets.yaml /home/yxa/Work/uni/infex/k8s/base/02-secrets.yaml.template
```

Create `k8s/base/02-secrets.yaml.template`:

```yaml
# TEMPLATE — Do not commit with real values
# Copy to 02-secrets.yaml and fill in before deploying:
#   cp 02-secrets.yaml.template 02-secrets.yaml
#   # Edit 02-secrets.yaml with real values
#   # Values must be base64 encoded: echo -n 'value' | base64
apiVersion: v1
kind: Secret
metadata:
  name: infex-secrets
  namespace: infex
type: Opaque
data:
  BETTER_AUTH_SECRET: "<base64-encoded-secret>"     # REQUIRED: openssl rand -base64 32 | base64
  DATABASE_URL: "<base64-encoded-url>"               # REQUIRED: postgres://user:pass@host:5432/infex
  REDIS_URL: "<base64-encoded-url>"                  # REQUIRED: redis://host:6379
  OPENROUTER_API_KEY: "<base64-encoded-key>"         # REQUIRED: your OpenRouter API key
  QDRANT_URL: "<base64-encoded-url>"                 # REQUIRED: http://qdrant:6333
```

Add to `.gitignore`:

```
k8s/base/02-secrets.yaml
```

- [ ] **Step 2: Commit**

```bash
git add k8s/base/02-secrets.yaml.template .gitignore
git rm --cached k8s/base/02-secrets.yaml 2>/dev/null || true
git commit -m "security: replace hardcoded K8s secrets with template"
```

---

### Task 15: K8s Manifest Updates (Probes, Resources, Network Policies)

**Files:**
- Modify: `k8s/production/20-api.yaml`
- Modify: `k8s/production/40-networkpolicy.yaml`

- [ ] **Step 1: Update API deployment with proper probes and resources**

In `k8s/production/20-api.yaml`, update the container spec:

```yaml
resources:
  requests:
    memory: "256Mi"
    cpu: "200m"
  limits:
    memory: "512Mi"
    cpu: "500m"
livenessProbe:
  httpGet:
    path: /health
    port: 4000
  initialDelaySeconds: 10
  periodSeconds: 30
  failureThreshold: 3
readinessProbe:
  httpGet:
    path: /ready
    port: 4000
  initialDelaySeconds: 5
  periodSeconds: 10
  failureThreshold: 3
startupProbe:
  httpGet:
    path: /health
    port: 4000
  initialDelaySeconds: 15
  periodSeconds: 5
  failureThreshold: 12
```

- [ ] **Step 2: Tighten network policies**

In `k8s/production/40-networkpolicy.yaml`, ensure:
- API pods can reach: PostgreSQL (5432), Redis (6379), Qdrant (6333)
- Worker pods can reach: Redis (6379), Qdrant (6333), Ollama (11434)
- Workers can reach external (OpenRouter API) via egress
- All other inter-pod traffic is denied by default

- [ ] **Step 3: Commit**

```bash
git add k8s/production/20-api.yaml k8s/production/40-networkpolicy.yaml
git commit -m "infra: update K8s probes, resource limits, and network policies"
```
