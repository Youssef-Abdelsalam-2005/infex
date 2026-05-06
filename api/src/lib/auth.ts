import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { db } from '../db';
import * as schema from '../db/schema';
import * as authSchema from '../db/auth-schema';
import { user } from '../db/auth-schema';

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema: {
      ...authSchema,
      ...schema,
    },
  }),
  databaseHooks: {
    user: {
      create: {
        before: async () => {
          // Check if any user already exists
          const existingUsers = await db.select({ id: user.id }).from(user).limit(1);
          if (existingUsers.length > 0) {
            throw new Error('Signups are disabled. Only one user account is allowed.');
          }
        },
      },
    },
  },
  secret: (() => {
    const secret = process.env.BETTER_AUTH_SECRET;
    if (!secret) {
      throw new Error('BETTER_AUTH_SECRET environment variable is required');
    }
    return secret;
  })(),
  baseURL: process.env.BETTER_AUTH_URL || 'http://localhost:4000',
  basePath: '/api/auth',
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7, // 7 days
    updateAge: 60 * 60 * 24, // update session every 24 hours
    cookieCache: {
      enabled: true,
      maxAge: 60 * 5, // 5 minutes
    },
  },
  user: {
    additionalFields: {
      role: {
        type: 'string',
        required: false,
        defaultValue: 'user',
        input: false,
      },
    },
  },
  trustedOrigins: [
    process.env.APP_URL || 'http://localhost:3000',
  ],
  advanced: {
    trustProxy: true,
    defaultCookieAttributes: {
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
    },
    crossSubDomainCookies: {
      enabled: true,
      domain: '.chorus-ai.co',
    },
  },
});

export type Session = typeof auth.$Infer.Session;
