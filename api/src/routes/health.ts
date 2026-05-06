import { Hono } from 'hono';
import { db } from '../db';
import { sql } from 'drizzle-orm';
import { logger } from '../lib/logger';

const health = new Hono();

// Liveness — is the process alive?
health.get('/health', (c) => {
  return c.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Readiness — can it serve traffic?
health.get('/ready', async (c) => {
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
    const IORedis = (await import('ioredis')).default;
    const redis = new IORedis(process.env.REDIS_URL || 'redis://localhost:6379', {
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

export default health;
