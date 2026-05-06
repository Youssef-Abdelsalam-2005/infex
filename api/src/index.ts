import { Hono } from 'hono';
import { logger } from 'hono/logger';
import { cors } from 'hono/cors';
import { createHash } from 'crypto';
import { eq } from 'drizzle-orm';
import { startWorkers } from './workers';
import ingest from './routes/ingest';
import query from './routes/query';
import jobs from './routes/jobs';
import collections from './routes/collections';
import documents from './routes/documents';
import apiKeysRoute from './routes/api-keys';
import { ensureCollection } from './services/vector/qdrant';
import { auth } from './lib/auth';
import { db } from './db';
import { apiKeys } from './db/schema';
import type { AppEnv } from './lib/types';
import { user as userTable, user } from './db/auth-schema';

const app = new Hono<AppEnv>();

app.use('*', logger());
app.use('*', cors({
  origin: process.env.APP_URL || 'http://localhost:3000',
  allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization'],
  exposeHeaders: ['Content-Length'],
  credentials: true,
  maxAge: 86400,
}));

// Better Auth handler
app.all('/api/auth/*', (c) => {
  return auth.handler(c.req.raw);
});

// Public endpoint to check if signups are allowed
app.get('/api/auth/status', async (c) => {
  const existingUsers = await db.select({ id: user.id }).from(user).limit(1);
  return c.json({
    signupsEnabled: existingUsers.length === 0,
    hasUser: existingUsers.length > 0,
  });
});

// Helper to hash API key
function hashApiKey(key: string): string {
  return createHash('sha256').update(key).digest('hex');
}

// Session middleware — resolve auth for all API routes
app.use('/api/v1/*', async (c, next) => {
  // Check for API key in Authorization header (Bearer token)
  const authHeader = c.req.header('Authorization');
  
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.substring(7);
    
    // Check if it's an API key (starts with infex_)
    if (token.startsWith('infex_')) {
      const keyHash = hashApiKey(token);
      
      // Look up the API key
      const [apiKey] = await db
        .select({
          id: apiKeys.id,
          userId: apiKeys.userId,
          expiresAt: apiKeys.expiresAt,
        })
        .from(apiKeys)
        .where(eq(apiKeys.keyHash, keyHash))
        .limit(1);
      
      if (!apiKey) {
        return c.json({ error: 'Invalid API key' }, 401);
      }
      
      // Check expiration
      if (apiKey.expiresAt && apiKey.expiresAt < new Date()) {
        return c.json({ error: 'API key expired' }, 401);
      }
      
      // Get the user
      const [apiKeyUser] = await db
        .select()
        .from(userTable)
        .where(eq(userTable.id, apiKey.userId))
        .limit(1);
      
      if (!apiKeyUser) {
        return c.json({ error: 'User not found' }, 401);
      }
      
      // Update last used timestamp (fire and forget)
      db.update(apiKeys)
        .set({ lastUsedAt: new Date() })
        .where(eq(apiKeys.id, apiKey.id))
        .execute()
        .catch(() => {}); // Ignore errors
      
      // Set user context
      c.set('user', apiKeyUser);
      c.set('session', null);
      return next();
    }
  }
  
  // Fall back to session auth
  const session = await auth.api.getSession({
    headers: c.req.raw.headers,
  });

  if (!session) {
    return c.json({ error: 'Unauthorized' }, 401);
  }

  c.set('user', session.user);
  c.set('session', session.session);
  return next();
});

// Start background workers
startWorkers();

// Ensure Qdrant collection exists on startup
ensureCollection().catch(err => {
  console.error('Failed to ensure Qdrant collection:', err);
});

// Health check
app.get('/', (c) => {
  return c.json({ status: 'ok', service: 'Infex Ingestion API' });
});

app.get('/health', (c) => {
  return c.json({ status: 'healthy', timestamp: new Date().toISOString() });
});

// API routes
app.route('/api/v1/ingest', ingest);
app.route('/api/v1/query', query);
app.route('/api/v1/jobs', jobs);
app.route('/api/v1/collections', collections);
app.route('/api/v1/documents', documents);
app.route('/api/v1/api-keys', apiKeysRoute);

const port = parseInt(process.env.API_PORT || '4000');

export default {
  port,
  fetch: app.fetch,
};

// Explicit server start for Bun
if (import.meta.main) {
  console.log(`🚀 Infex API server starting on port ${port}`);
}
