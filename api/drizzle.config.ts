import type { Config } from 'drizzle-kit';

export default {
  schema: ['./src/db/schema.ts', './src/db/auth-schema.ts'],
  out: './drizzle',
  driver: 'pg',
  dbCredentials: {
    connectionString: process.env.DATABASE_URL || 'postgresql://postgres:postgres@postgres:5432/infex',
  },
} satisfies Config;

