import { Hono } from 'hono';
import { z } from 'zod';
import { validateBody } from '../middleware/validate';
import { db } from '../db';
import { apiKeys } from '../db/schema';
import { eq, and } from 'drizzle-orm';
import { randomBytes, createHash } from 'crypto';
import type { AppEnv } from '../lib/types';

const createApiKeySchema = z.object({
  name: z.string().min(1).max(100),
  expiresInDays: z.number().int().min(1).optional(),
});

const app = new Hono<AppEnv>();

// Generate a secure API key
function generateApiKey(): string {
  const bytes = randomBytes(32);
  return `infex_${bytes.toString('base64url')}`;
}

// Hash the API key for storage
function hashApiKey(key: string): string {
  return createHash('sha256').update(key).digest('hex');
}

// List all API keys for the current user
app.get('/', async (c) => {
  const user = c.get('user');
  if (!user) {
    return c.json({ error: 'Unauthorized' }, 401);
  }

  const keys = await db
    .select({
      id: apiKeys.id,
      name: apiKeys.name,
      keyPrefix: apiKeys.keyPrefix,
      lastUsedAt: apiKeys.lastUsedAt,
      expiresAt: apiKeys.expiresAt,
      createdAt: apiKeys.createdAt,
    })
    .from(apiKeys)
    .where(eq(apiKeys.userId, user.id))
    .orderBy(apiKeys.createdAt);

  return c.json({ apiKeys: keys });
});

// Create a new API key
app.post('/', validateBody(createApiKeySchema), async (c) => {
  const user = c.get('user');
  if (!user) {
    return c.json({ error: 'Unauthorized' }, 401);
  }

  const { name, expiresInDays } = c.get('validatedBody') as z.infer<typeof createApiKeySchema>;

  const key = generateApiKey();
  const keyHash = hashApiKey(key);
  const keyPrefix = key.substring(0, 12) + '...'; // Show "infex_xxxx..."

  const expiresAt = expiresInDays
    ? new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000)
    : null;

  const [created] = await db
    .insert(apiKeys)
    .values({
      userId: user.id,
      name: name.trim(),
      keyHash,
      keyPrefix,
      expiresAt,
    })
    .returning({
      id: apiKeys.id,
      name: apiKeys.name,
      keyPrefix: apiKeys.keyPrefix,
      expiresAt: apiKeys.expiresAt,
      createdAt: apiKeys.createdAt,
    });

  // Return the full key only once - it won't be retrievable again
  return c.json({
    apiKey: {
      ...created,
      key, // The full key - show only once!
    },
    message: 'Save this key securely. You won\'t be able to see it again.',
  }, 201);
});

// Delete an API key
app.delete('/:id', async (c) => {
  const user = c.get('user');
  if (!user) {
    return c.json({ error: 'Unauthorized' }, 401);
  }

  const id = c.req.param('id');

  const result = await db
    .delete(apiKeys)
    .where(and(eq(apiKeys.id, id), eq(apiKeys.userId, user.id)))
    .returning({ id: apiKeys.id });

  if (result.length === 0) {
    return c.json({ error: 'API key not found' }, 404);
  }

  return c.json({ message: 'API key deleted' });
});

export default app;
