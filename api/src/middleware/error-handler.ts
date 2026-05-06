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

  return c.json(
    {
      error: 'Internal server error',
      requestId,
    },
    500
  );
};
