import type { MiddlewareHandler } from 'hono';

interface RateLimitOptions {
  max: number;
  windowMs: number;
  store?: 'redis' | 'memory';
  prefix?: string;
}

const memoryStore = new Map<string, { count: number; resetAt: number }>();

function checkMemoryLimit(key: string, max: number, windowMs: number) {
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

async function checkRedisLimit(key: string, max: number, windowMs: number) {
  // Lazy import to avoid requiring redis in tests
  const IORedis = (await import('ioredis')).default;
  const redis = new IORedis(process.env.REDIS_URL || 'redis://localhost:6379', {
    maxRetriesPerRequest: 1,
    lazyConnect: true,
  });

  try {
    const now = Date.now();
    const windowKey = `${key}:${Math.floor(now / windowMs)}`;

    const count = await redis.incr(windowKey);
    if (count === 1) {
      await redis.pexpire(windowKey, windowMs);
    }

    const remaining = Math.max(0, max - count);
    const resetAt = (Math.floor(now / windowMs) + 1) * windowMs;

    return { allowed: count <= max, remaining, resetAt };
  } finally {
    await redis.quit();
  }
}

export function rateLimit(options: RateLimitOptions): MiddlewareHandler {
  const { max, windowMs, store = 'redis', prefix = 'rl' } = options;

  return async (c, next) => {
    const userId = c.get('user')?.id;
    const identifier = userId || c.req.header('x-forwarded-for') || 'anonymous';
    const key = `${prefix}:${c.req.path}:${identifier}`;

    const result =
      store === 'memory'
        ? checkMemoryLimit(key, max, windowMs)
        : await checkRedisLimit(key, max, windowMs);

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
