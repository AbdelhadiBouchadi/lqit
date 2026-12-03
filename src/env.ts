import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

/**
 * The ONLY file in src/ that reads process.env (lint enforces it).
 * Imported by next.config.ts, so a missing or malformed variable fails `next dev` and `next build`.
 * A new variable goes here and in .env.example in the same commit (AGENTS.md §4 rule 8).
 */
export const env = createEnv({
  server: {
    /** Neon `dev` branch, pooled connection: the app and Trigger.dev tasks. */
    DATABASE_URL: z.url(),
    /** Same Neon branch, direct connection: drizzle-kit only (DDL needs a session). */
    DATABASE_URL_UNPOOLED: z.url(),
    /** Trigger.dev secret key (tr_dev_… locally, tr_prod_… on Vercel). */
    TRIGGER_SECRET_KEY: z.string().startsWith("tr_"),
    /** Signs Better Auth's session cookies (`openssl rand -base64 32`). Rotating it signs every user out. */
    BETTER_AUTH_SECRET: z.string().min(32),
    /** Better Auth's base URL: http://localhost:3000 locally, the *.vercel.app URL on Vercel. */
    BETTER_AUTH_URL: z.url(),
  },
  client: {
    /** Public base URL: http://localhost:3000 locally, the *.vercel.app URL in production. */
    NEXT_PUBLIC_APP_URL: z.url(),
  },
  shared: {
    /** Set by Next.js itself (`next dev` → development, `next build`/`start` → production). Gates dev-only pages (/systeme). */
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  },
  // Next.js inlines NEXT_PUBLIC_* at build time only when written out literally, so client (and shared) vars are listed here.
  experimental__runtimeEnv: {
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    NODE_ENV: process.env.NODE_ENV,
  },
  // `PORT=` in a .env file means "unset", not "empty string".
  emptyStringAsUndefined: true,
  // Only the CI lint job sets this: it runs without secrets and never executes the app.
  skipValidation: !!process.env.SKIP_ENV_VALIDATION,
});
