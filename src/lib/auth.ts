import 'server-only';

import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { nextCookies } from 'better-auth/next-js';
import { headers } from 'next/headers';
import { cache } from 'react';

import { db } from '@/database';
import * as schema from '@/database/schema';
import { env } from '@/env';
import {
  AUTH_RATE_LIMIT,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from '@/modules/auth/constants';

// no verification or reset e-mails: there's no free e-mail provider
export const auth = betterAuth({
  secret: env.BETTER_AUTH_SECRET,
  baseURL: env.BETTER_AUTH_URL,
  database: drizzleAdapter(db, { provider: 'pg', schema: { ...schema } }),
  emailAndPassword: {
    enabled: true,
    // same bounds as signUpSchema; the server is the authority
    minPasswordLength: PASSWORD_MIN_LENGTH,
    maxPasswordLength: PASSWORD_MAX_LENGTH,
    autoSignIn: true,
  },
  session: {
    // a revoked session lives up to 5 min on another device; fine with no admin revocation
    cookieCache: { enabled: true, maxAge: 5 * 60 },
  },
  rateLimit: AUTH_RATE_LIMIT,
  advanced: {
    // vercel overwrites x-forwarded-for, so a caller can't pick its own bucket
    ipAddress: { ipAddressHeaders: ['x-forwarded-for'] },
  },
  // must stay the last plugin
  plugins: [nextCookies()],
});

// cache() shares one lookup per request; cookieCache skips postgres for 5 min
export const getSession = cache(async () =>
  auth.api.getSession({ headers: await headers() }),
);
