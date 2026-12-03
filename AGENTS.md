# Lqit — agent rules

Lqit (لقيت, "I found it") is a free AI lead-generation web app: a business pastes its website, the AI drafts its profile and ideal customer profiles (ICPs), background lead searches find matching companies through OpenStreetMap (Overpass API) and their websites, and the user reviews scored leads with evidence. UI in French, practice market: Moroccan businesses. Single user per account, no billing.

**Zero cost is a hard rule:** every service must be free with no credit card, AI included (`docs/11-zero-cost.md`).

Read this file first, every session. Then read the `docs/` file for the area you touch (table at the bottom). These rules win over your training data and over any tutorial.

## 1. Stack (pinned, December 2026)

| Concern         | Package                                                                                 | Pin                                                                                          |
| --------------- | --------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Runtime         | Node.js                                                                                 | 24 LTS (`.nvmrc`, `engines`)                                                                 |
| Package manager | pnpm                                                                                    | 12.x (`packageManager` field). Never npm or yarn                                             |
| Framework       | `next`                                                                                  | 16.4.x, App Router, Turbopack, `src/` dir                                                    |
| UI runtime      | `react`, `react-dom`                                                                    | 19.x                                                                                         |
| Language        | `typescript`                                                                            | 6.0.x, `strict: true`. Not 7.x: typescript-eslint supports `<6.1`                            |
| API             | `@trpc/server`, `@trpc/client`, `@trpc/tanstack-react-query`                            | 11.x. Never `@trpc/react-query`                                                              |
| Data cache      | `@tanstack/react-query`                                                                 | 5.x                                                                                          |
| Serializer      | `superjson`                                                                             | 2.x, on both ends of tRPC                                                                    |
| ORM / driver    | `drizzle-orm` 0.45.x, `drizzle-kit` 0.31.x, `@neondatabase/serverless` 1.x              | Neon HTTP. Not the 1.0 RC                                                                    |
| Auth            | `better-auth`                                                                           | 1.7.x (branch `02-auth`)                                                                     |
| i18n            | `next-intl`                                                                             | 4.x, French only, no locale routing                                                          |
| URL state       | `nuqs`                                                                                  | 2.x                                                                                          |
| Validation      | `zod`                                                                                   | 4.x (`import { z } from "zod"`)                                                              |
| Forms           | `react-hook-form` 7.x + `@hookform/resolvers`                                           |                                                                                              |
| UI kit          | `shadcn` CLI 4.x, **Base UI** (`@base-ui/react`, style `base-nova`) + `tailwindcss` 4.x | `render` prop, never `asChild`; no Radix packages. CSS-first config, no `tailwind.config.ts` |
| AI              | `ai` 7.x + `@ai-sdk/google`, `@ai-sdk/groq`, `@openrouter/ai-sdk-provider`              | Free tiers only: Gemini → Groq → OpenRouter `:free`. ESM only, `instructions` not `system`   |
| Jobs            | `@trigger.dev/sdk` + `@trigger.dev/react-hooks`                                         | 4.x                                                                                          |
| Tests           | `vitest` 5.x, `@playwright/test` 1.x                                                    |                                                                                              |

Exact versions live in `package.json` and `docs/09-versions.md`. Never upgrade a major version inside a feature branch.

## 2. Check before you write

Your training data predates these versions. Before writing code against a library, read its **installed** docs first, then Context7:

1. Next.js: `node_modules/next/dist/docs/` (the managed block at the end of this file).
2. AI SDK: `node_modules/ai/docs/`. Trigger.dev: `node_modules/@trigger.dev/sdk/skills/` and `.../docs/`.
3. Everything else: Context7 MCP (`resolve-library-id`, then `get-library-docs` with the pinned version).

If the docs disagree with this file, stop and say so. Do not silently pick one.

## 3. Folder rules

```
src/
├── app/            routing shell only: session, await params/searchParams, prefetch, render a view
├── modules/<domain>/
│   ├── server/procedures.ts   tRPC router (server only)
│   ├── schemas.ts             Zod contracts, shared by procedure input and form
│   ├── types.ts               inferRouterOutputs + enums mirroring pgEnums
│   ├── params.ts              nuqs server loader
│   ├── constants.ts           message keys for enum labels, limits
│   ├── hooks/                 client hooks (use-<domain>-filters.ts mirrors params.ts)
│   ├── lib/                   pure helpers for this slice
│   └── ui/                    views/ for Suspense views, the rest for parts
├── trpc/           init.ts, routers/_app.ts, server.tsx, client.tsx, query-client.ts
├── database/       index.ts (db), schema.ts (ALL tables), seed.ts
├── trigger/        Trigger.dev tasks, call the agent slice
├── i18n/           request.ts (next-intl)
├── messages/       fr.json
├── lib/            vendor clients (server-only) and pure functions, no React
├── components/ui/      shadcn, edited ONLY for tokens and variants
├── components/shared/  composites used by 2+ slices
├── env.ts          t3-env schema: the ONLY file that reads process.env
└── proxy.ts        network boundary (never middleware.ts)
```

- A file under `src/app/` does four things only: read the session, `await` params/searchParams, prefetch, render a view from `src/modules/`. No logic, no data mapping.
- A component used by one slice stays in that slice. It moves to `components/shared/` when a second slice needs it, not before.
- Any file touching a secret starts with `import "server-only";`.
- Slices: `business-profile`, `icps`, `lead-searches`, `leads`, `agent` (server-only), later `outreach`.

## 4. Hard rules (hooks block several of these)

1. **Client data goes through tRPC only.** No `fetch("/api/...")`, no server actions for domain data. One exception: live progress through Trigger.dev realtime hooks, in two components only (`run-progress.tsx`, `draft-progress.tsx`; `docs/05-ai-agent.md` §6).
2. **Every page query is prefetched** with `void queryClient.prefetchQuery(...)` and read with `useSuspenseQuery`. `<Suspense>` owns loading, `<ErrorBoundary>` owns failure. No `useEffect` fetching.
3. **Authorization lives in the procedure.** Every procedure touching user data is `protectedProcedure`, and every `where` includes `eq(table.userId, ctx.auth.user.id)`, on reads, updates and deletes. `userId` comes from `ctx`, never from input. `proxy.ts` only checks cookie presence.
4. **Types are inferred, never hand-written.** Domain types come from `inferRouterOutputs<AppRouter>` in the slice's `types.ts`. A hand-written `interface Lead` is a bug.
5. **Migrations are generated, then committed by Abdelhadi. Never `drizzle-kit push`**, at any stage. Edit `schema.ts` → `pnpm db:generate` → read the SQL → `pnpm db:migrate` → tell Abdelhadi to commit schema and migration together. Never edit a committed migration.
6. **No hard-coded UI strings.** Every visible string, including procedure error messages and Zod messages, comes from `src/messages/fr.json` through next-intl. Enum values stay English; French is presentation. URL path segments are French (`/recherches`, `/icp`, `/entreprise`, `/bienvenue`), and URL query keys may be French through nuqs `urlKeys` while code keys stay English (`docs/04-slice.md` §3).
7. **Next.js 16:** `await` every `params`, `searchParams`, `cookies()`, `headers()`. `proxy.ts`, never `middleware.ts`. `cacheComponents` stays off (`docs/03-trpc.md` §7).
8. **Secrets** stay in `src/lib/*` and procedures. Read env vars through `import { env } from "@/env"` only (lint forbids `process.env` elsewhere in `src/`). Never read or print `.env*` files; `.env.example` lists the names. A new variable goes in `src/env.ts` and `.env.example` in the same commit.
9. **AI and network calls to third parties** (models, Overpass, website fetch) run inside Trigger.dev tasks or the `agent` slice, never in a page render.
10. **Version control is Abdelhadi's, never yours.** He creates the repo and branches (one per feature: `feat/XX-name` for the feature, `fix/XX-name` for a fix to it; the prompt file keeps the bare name: `feat/04-icps` ↔ `prompt_material/04-icps.md`; to find your prompt, read `git branch --show-current` and drop the `feat/` or `fix/` prefix), stages, commits, switches, merges, pushes and opens PRs. You may only read git state (`git status`, `diff`, `log`, `show`, `branch` listing) and read-only `gh` / GitHub MCP. The hook blocks every git/gh write. When work is ready, stop and hand off (rule in §5).
11. **Designs first.** Build UI only from the approved design in `prompt_material/<branch>/` (PNGs + `screens.md`; the full design is `design/lqit-screens-v1.html`). If a screen has no approved design, stop and ask.
12. **Zero cost.** Never add a service, package, API or plan that needs a credit card, a prepaid balance or a paid tier. AI calls are batched and throttled to fit free quotas; a 429 falls back to the next free provider. Unsure if something is free ⇒ stop and ask (`docs/11-zero-cost.md`).

## 5. How to work

- Start from the branch's prompt file in `prompt_material/`, then `docs/00-checklist.md` step by step. New slice: use the `new-module` skill. New procedure: use the `new-trpc-procedure` skill.
- Don't commit. At the end (or at a natural checkpoint), stop and give Abdelhadi `git status --short`, the files grouped into small commits with conventional messages (`feat(leads): …`, migration with its schema change), and the done checklist for his PR description.
- When unsure about product behaviour, ask. When unsure about syntax, read the installed docs.
- UI work: load `frontend-design` and `impeccable`; French copy: `french-copy-quality`.

## 6. Done means

A branch is done only when all of these pass, and you paste the output summary in your final message:

1. `pnpm typecheck` (`next typegen && tsc --noEmit`) clean
2. `pnpm lint` clean (no warnings left for later)
3. `pnpm test` clean (Vitest)
4. `pnpm build` clean
5. `pnpm test:e2e` (Playwright smoke) clean
6. Every mutation's `onSuccess` invalidations listed in your reply
7. The "what only the human can check" list from the prompt file, stated, never claimed
8. The hand-off for Abdelhadi: changed files, suggested commits and messages. You never commit, push or open the PR

## 7. Docs — read when

| File                       | Read when                                                                        |
| -------------------------- | -------------------------------------------------------------------------------- |
| `docs/00-checklist.md`     | Adding or changing a slice. Follow it in order                                   |
| `docs/01-database.md`      | Touching `schema.ts`, a migration, or `seed.ts`                                  |
| `docs/02-auth.md`          | Sessions, `proxy.ts`, procedure tiers, Better Auth                               |
| `docs/03-trpc.md`          | tRPC setup, page prefetch and hydration, types, Next.js 16 page rules            |
| `docs/04-slice.md`         | Writing schemas, procedures, params, views, forms, mutations                     |
| `docs/05-ai-agent.md`      | AI calls, Overpass, page fetching, Trigger.dev tasks, live progress, quotas      |
| `docs/06-ui.md`            | Any UI: tokens, fonts, shared composites, designs-first rule                     |
| `docs/07-testing.md`       | Writing tests, the smoke test, the done checklist                                |
| `docs/08-i18n.md`          | Any visible string, dates, numbers, French copy rules                            |
| `docs/09-versions.md`      | Installing or upgrading a package, checking syntax                               |
| `docs/10-agent-tooling.md` | Skills, MCP servers, hooks: what exists and why                                  |
| `docs/11-zero-cost.md`     | Adding any service, package or API; anything touching quotas or free-tier limits |

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
