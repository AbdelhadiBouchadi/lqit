# 01 — Database (Drizzle + Neon HTTP)

Read this before touching `src/database/schema.ts`, any migration, or `seed.ts`.

## 1. Connection

```ts
// src/database/index.ts
import 'server-only';
import { drizzle } from 'drizzle-orm/neon-http';
import { env } from '@/env';

export const db = drizzle(env.DATABASE_URL); // pooled URL
```

- Two URLs from the same Neon branch: `DATABASE_URL` (pooled, the app) and `DATABASE_URL_UNPOOLED` (direct, `drizzle-kit` only). Both are validated in `src/env.ts`.
- `db` is imported **only** from `src/trpc/init.ts`, `src/modules/*/server/**`, `src/lib/auth.ts`, `src/trigger/**`, `src/database/seed.ts`, `scripts/*` and route handlers. Never in a `"use client"` file.
- The HTTP driver has **no interactive transactions.** Never assume two `await db…` calls are atomic. Invariants that must hold under concurrency (one lead per domain per user) are database constraints, and the procedure maps the violation.
- Each statement is one HTTP round trip. Prefer a join or a correlated subquery (`db.$count`, `sql<number>`) over N queries in a loop.
- Trigger.dev tasks use the same `db`. A task that writes many leads uses one multi-row `insert … onConflictDoNothing()` per batch, not one insert per lead.

## 2. Migrations — never `push`

```ts
// drizzle.config.ts
import { config } from 'dotenv';
import { defineConfig } from 'drizzle-kit';

config({ path: '.env.local' }); // `dotenv/config` only reads .env; secrets live in .env.local

export default defineConfig({
  out: './drizzle',
  schema: './src/database/schema.ts',
  dialect: 'postgresql',
  dbCredentials: { url: process.env.DATABASE_URL_UNPOOLED! }, // direct URL for DDL; config files are the one place outside src/env.ts that read process.env
  strict: true,
  verbose: true,
});
```

```jsonc
"scripts": {
  "db:generate": "drizzle-kit generate",
  "db:migrate": "drizzle-kit migrate",
  "db:check": "drizzle-kit check",
  "db:studio": "drizzle-kit studio",
  "db:seed": "tsx --env-file-if-exists=.env.local --conditions=react-server src/database/seed.ts"
}
```

Every script that runs app code outside Next (`db:seed`, `scripts/*`) uses `tsx --env-file-if-exists=.env.local --conditions=react-server`: the first loads the secrets, the second makes `import "server-only"` resolve outside Next. `trigger.config.ts` sets the same `react-server` condition for tasks.

**`drizzle-kit push` is forbidden at every stage, including local dev.** A hook blocks it, and there is no `db:push` script. Hand-written SQL (unique indexes on expressions, CHECK constraints) lives in `drizzle/` and `push` would drop it.

Workflow, always: edit `schema.ts` → `pnpm db:generate` → **read the generated SQL** → `pnpm db:migrate` → Abdelhadi commits the schema and the migration in the same commit (the agent never commits; it lists them together in its hand-off). A committed migration is never edited (a hook blocks it); fix forward with a new one.

**Neon branches** (Free plan: 10 per project): local dev uses a branch named `dev`, production uses `main`, and Vercel previews share a `preview` branch rather than one per git branch, to stay under the limit and the 100 CU-hours per month. Migrations run against `dev` first. The Neon MCP can create a branch to test a risky migration.

## 3. Conventions

| Rule                                                                                                                                                                                                           | Why                                                       |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| IDs are `text` + `$defaultFn(() => nanoid())`. Never `serial`                                                                                                                                                  | Non-enumerable, known before insert                       |
| **Every domain table has `userId` → `user.id`, `onDelete: "cascade"`**                                                                                                                                         | Tenancy is a column. Deleting an account is one statement |
| Every table has `createdAt` + `updatedAt`, `notNull().defaultNow()`; `updatedAt` also `.$onUpdate(() => new Date())`                                                                                           | Stable ordering, honest timestamps                        |
| States are `pgEnum`, **values English snake_case**                                                                                                                                                             | The DB rejects bad states; French is presentation         |
| Structured AI output stored as `jsonb`, typed with `.$type<z.infer<typeof schema>>()`                                                                                                                          | One Zod contract for AI output, DB and UI                 |
| No money columns: the app is free and every service is free (`docs/11-zero-cost.md`). Runs store usage counters (`aiRequests`, `inputTokens`, `outputTokens`, `overpassRequests`, `pagesFetched`) as `integer` | Quota use per run is known                                |
| Instants are `timestamp with time zone` (`{ withTimezone: true }`)                                                                                                                                             | Store UTC, render Africa/Casablanca                       |
| Nullable means "not yet known". Never `""` or `0` as unknown                                                                                                                                                   | Honest data                                               |
| Containment FKs cascade (`leads.searchId`); reference FKs `set null` (`leads.icpId`)                                                                                                                           | Deleting an ICP must not delete found leads               |
| An index on every filtered or sorted column, composite starting with `user_id` for list screens                                                                                                                | Every list is scoped by user first                        |

## 4. Constraints the database enforces

- `leads`: unique index on `(user_id, domain)` where `domain is not null`, so a company is never stored twice for one user. Inserts use `onConflictDoNothing()`; a duplicate is a skip, not an error.
- `business_profiles`: unique on `user_id` (one per user).
- `overpass_cache`: primary key on the query hash, `expiresAt` indexed; rows older than 7 days are ignored and overwritten.
- `leads.score`: CHECK `score between 0 and 100`.
- Postgres `23505` (unique) from a user action maps to `TRPCError({ code: "CONFLICT", message: "errors.<slice>.duplicate" })`. An unhandled constraint error reaching the user as a 500 is a bug.

## 5. Data model (to refine branch by branch)

The sketch lives in `02-architecture-plan.md` §4 (project files). Tables arrive with their branch: none in `00-foundation`, Better Auth tables in `02-auth`, `business_profiles` in `03`, `icps` in `04`, `lead_searches` + `overpass_cache` + `leads` + `lead_evidence` in `05` (the run writes leads and its page shows them), `lead_events` in `06`. Columns per table: the branch's prompt file (§3 "Data model"). Leads hold business data only: no person's name or role. Leads from OpenStreetMap carry `source = 'osm'` and `osmId` (e.g. `node/123456`) instead of a Google place id.

## 6. Seed

`src/database/seed.ts` is the **only** sanctioned fake data. Idempotent (fixed ids, `onConflictDoNothing`). It grows with every branch: Moroccan businesses (Casablanca, Rabat, Tanger, Marrakech), `+212` phones, `.ma` domains, every enum value represented, long names to test truncation. In `07-demo-and-limits` it also creates the public demo account with finished runs (the demo never starts live runs).
