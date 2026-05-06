import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { env } from '../lib/config';
import * as schema from './schema';
import * as authSchema from './auth-schema';

const client = postgres(env.DATABASE_URL);
export const db = drizzle(client, { schema: { ...schema, ...authSchema } });
