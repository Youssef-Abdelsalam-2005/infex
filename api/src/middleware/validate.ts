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
          details: result.error.issues.map((i: any) => ({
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
