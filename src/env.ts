import { createEnv } from "@t3-oss/env-nextjs";
import { z } from "zod";

/** Imported by next.config.ts, so a missing or malformed variable fails `next dev` and `next build`. */
export const env = createEnv({
  server: {
    /** Neon `dev` branch, pooled connection: the app and Trigger.dev tasks. */
    DATABASE_URL: z.url(),
    /** Same Neon branch, direct connection: drizzle-kit only (DDL needs a session). */
    DATABASE_URL_UNPOOLED: z.url(),
    /** tr_dev_… locally, tr_prod_… on Vercel. */
    TRIGGER_SECRET_KEY: z.string().startsWith("tr_"),
    /** Signs Better Auth's session cookies (`openssl rand -base64 32`). Rotating it signs every user out. */
    BETTER_AUTH_SECRET: z.string().min(32),
    /** http://localhost:3000 locally, the *.vercel.app URL on Vercel. */
    BETTER_AUTH_URL: z.url(),
    // only Trigger.dev tasks call models, so the app builds without them; a provider without a key leaves the chain
    GOOGLE_GENERATIVE_AI_API_KEY: z.string().min(1).optional(),
    GROQ_API_KEY: z.string().min(1).optional(),
    OPENROUTER_API_KEY: z.string().min(1).optional(),
    AI_MODEL_GEMINI: z.string().min(1).default("gemini-3.5-flash"),
    AI_MODEL_GEMINI_LITE: z.string().min(1).default("gemini-3.5-flash-lite"),
    AI_MODEL_GROQ: z.string().min(1).default("openai/gpt-oss-120b"),
    AI_MODEL_OPENROUTER: z.string().min(1).default("nvidia/nemotron-3.5-super-vl:free"),
    // tasks only: without it the slow-site signal falls back to our own timing
    PAGESPEED_API_KEY: z.string().min(1).optional(),
    OVERPASS_URL: z.url().default("https://overpass-api.de/api/interpreter"),
    OVERPASS_USER_AGENT: z.string().min(1).default("Lqit/1.0"),
    DAILY_RUN_CAP_PER_USER: z.coerce.number().int().min(0).default(3),
    DAILY_RUN_CAP_GLOBAL: z.coerce.number().int().min(0).default(30),
    PLACES_MIN_CONFIDENCE: z.coerce.number().min(0).max(1).default(0.5),
    // outreach drafts share the free model quota with searches
    DAILY_DRAFT_CAP_PER_USER: z.coerce.number().int().min(0).default(10),
    // deep search: tasks open the browser, the app only reads the live view and releases sessions
    BROWSERBASE_API_KEY: z.string().min(1).optional(),
    // the sdk infers the project from the key; set it only when the key reaches several projects
    BROWSERBASE_PROJECT_ID: z.string().min(1).optional(),
    DEEP_DAILY_CAP_PER_USER: z.coerce.number().int().min(0).default(2),
    DEEP_DAILY_CAP_GLOBAL: z.coerce.number().int().min(0).default(5),
    DEEP_MONTHLY_CAP: z.coerce.number().int().min(0).default(20),
    // 50 of the free plan's 60 browser minutes a month; the rest covers sessions that run to their timeout
    BROWSER_SECONDS_MONTHLY_CAP: z.coerce.number().int().min(0).default(3000),
    // DEEP_SESSION_SECONDS_MAX, written out: next.config.ts loads this file before the app's path aliases exist
    DEEP_SESSION_SECONDS: z.coerce.number().int().min(60).max(390).default(300),
    // the public read-only account; tasks only get this one, the app reads both e-mails
    DEMO_ACCOUNT_EMAIL: z.email().optional(),
  },
  client: {
    /** http://localhost:3000 locally, the *.vercel.app URL in production. */
    NEXT_PUBLIC_APP_URL: z.url(),
    // public on purpose: the demo button signs in with them, and the account can't spend anything
    NEXT_PUBLIC_DEMO_ACCOUNT_EMAIL: z.email().optional(),
    // 128 is the longest password Better Auth accepts at sign-in
    NEXT_PUBLIC_DEMO_ACCOUNT_PASSWORD: z.string().min(16).max(128).optional(),
  },
  shared: {
    /** Set by Next.js itself. Gates dev-only pages (/systeme). */
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  },
  // Next.js inlines NEXT_PUBLIC_* at build time only when written out literally, so client (and shared) vars are listed here.
  experimental__runtimeEnv: {
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
    NEXT_PUBLIC_DEMO_ACCOUNT_EMAIL: process.env.NEXT_PUBLIC_DEMO_ACCOUNT_EMAIL,
    NEXT_PUBLIC_DEMO_ACCOUNT_PASSWORD: process.env.NEXT_PUBLIC_DEMO_ACCOUNT_PASSWORD,
    NODE_ENV: process.env.NODE_ENV,
  },
  // `PORT=` in a .env file means "unset", not "empty string".
  emptyStringAsUndefined: true,
  // Only the CI lint job sets this: it runs without secrets and never executes the app.
  skipValidation: !!process.env.SKIP_ENV_VALIDATION,
});
