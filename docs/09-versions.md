# 09 — Versions and how to check syntax

Checked against the npm registry on 2 December 2026. `00-foundation` installs these with exact versions; the lockfile is committed. **pnpm 12 reads its settings from `pnpm-workspace.yaml`, not `.npmrc`:** `saveExact: true`, `allowBuilds` denying install scripts that aren't needed, and `minimumReleaseAgeExclude` for a pin newer than pnpm's minimum release age (it added Trigger.dev 4.9.1 there). The project is ESM (`"type": "module"` in `package.json`); every tool (Next, drizzle-kit, tsx, the Trigger.dev CLI, Vitest, Playwright) runs with it. `tsconfig.json` sets `types: ["node"]`: TypeScript 6 no longer includes them by default.

## 1. Pins

| Package                                                       | Version    | Notes                                                                                                                               |
| ------------------------------------------------------------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Node.js                                                       | 24 LTS     | `.nvmrc` = `24`, `engines.node` = `>=24 <25`. AI SDK 7 needs ≥ 22. Vercel project set to 24.x                                       |
| pnpm                                                          | 12.25.1    | `"packageManager": "pnpm@12.25.1"`, used through Corepack. `pnpm approve-builds` when an install reports ignored build scripts      |
| next                                                          | 16.4.6     | `eslint-config-next` 16.4.6                                                                                                         |
| react, react-dom                                              | 19.3.x     |                                                                                                                                     |
| typescript                                                    | 6.0.x      | **Not 7.x**: `typescript-eslint` 8.x supports `<6.1`. Revisit when it supports 7                                                    |
| @trpc/server, @trpc/client, @trpc/tanstack-react-query        | 11.35.2    | all three identical                                                                                                                 |
| @tanstack/react-query                                         | 5.108.x    |                                                                                                                                     |
| superjson                                                     | 2.2.x      |                                                                                                                                     |
| drizzle-orm                                                   | 0.45.4     | 1.0 is still RC: don't adopt mid-v1                                                                                                 |
| drizzle-kit                                                   | 0.31.11    |                                                                                                                                     |
| @neondatabase/serverless                                      | 1.2.x      |                                                                                                                                     |
| better-auth                                                   | 1.7.x      | branch `02-auth`; its CLI is the `auth` package of the same version                                                                 |
| next-intl                                                     | 4.16.x     |                                                                                                                                     |
| nuqs                                                          | 2.10.x     | adapter `nuqs/adapters/next/app`                                                                                                    |
| zod                                                           | 4.6.x      |                                                                                                                                     |
| @t3-oss/env-nextjs                                            | latest 0.x | `src/env.ts`; check its Zod 4 support and `experimental__runtimeEnv` with Context7                                                  |
| react-hook-form                                               | 7.92.x     | `@hookform/resolvers` 7.x (check its Zod 4 import with Context7)                                                                    |
| tailwindcss, @tailwindcss/postcss                             | 4.3.x      | Through PostCSS (`postcss.config.mjs`). `create-next-app` 16.4 sets up a Turbopack-only loader instead: replaced in `00-foundation` |
| shadcn (CLI)                                                  | 4.23.x     | `--base base`, style `base-nova` (Base UI is the CLI default since July 2026)                                                       |
| @base-ui/react                                                | 1.x        | installed by the shadcn CLI; the primitives under `components/ui/`. No `@radix-ui/*`, no `vaul`                                     |
| ai                                                            | 7.0.x      | ESM only                                                                                                                            |
| @ai-sdk/google                                                | 4.0.x      | Gemini free tier, default provider                                                                                                  |
| @ai-sdk/groq                                                  | 4.0.x      | Groq free tier, fallback                                                                                                            |
| @openrouter/ai-sdk-provider                                   | 3.1.x      | OpenRouter `:free` models, last fallback (peer `ai@^7`)                                                                             |
| @trigger.dev/sdk, @trigger.dev/react-hooks, trigger.dev (CLI) | 4.9.x      | all identical                                                                                                                       |
| react-error-boundary                                          | 6.x        |                                                                                                                                     |
| sonner                                                        | 2.x        | through the shadcn `sonner` component                                                                                               |
| @tanstack/react-table                                         | 9.x        | decided in `01-design-system`: 9.3.1, `useTable` + `tableFeatures({ rowSelectionFeature })`; read `node_modules/@tanstack/react-table/skills/` |
| nanoid                                                        | 5.x or 6.x | check ESM compatibility with `tsx` for the seed                                                                                     |
| vitest                                                        | 5.1.x      |                                                                                                                                     |
| @playwright/test                                              | 1.65.x     |                                                                                                                                     |
| eslint                                                        | 10.x       | flat config only                                                                                                                    |
| tsx, dotenv                                                   | latest     | dev only                                                                                                                            |

## 2. How to check syntax before writing code

In this order:

1. **Installed docs** (always match the installed version):
   - Next.js: `node_modules/next/dist/docs/`
   - AI SDK: `node_modules/ai/docs/` (migration guide: `08-migration-guides/23-migration-guide-7-0.mdx`)
   - Trigger.dev: `node_modules/@trigger.dev/sdk/skills/*/SKILL.md` and `node_modules/@trigger.dev/sdk/docs/`
2. **Context7 MCP** for everything else: `resolve-library-id` → `get-library-docs` with the topic and the pinned version. Every prompt file lists the libraries to check.
3. The package's own `.d.ts` in `node_modules` when docs and behaviour disagree.

Never "fix" a type error by downgrading syntax to an older version's API.

## 3. Upgrades

- Patch and minor upgrades: a dedicated `chore/deps-<date>` branch, `pnpm up --latest` within the same major, full done checklist.
- Major upgrades: their own numbered branch and prompt file, with the migration guide read first.
- Never inside a feature branch.

## 4. Packages that arrived with shadcn (00-foundation, 3 December 2026)

- `cn`, published by shadcn (github.com/shadcn-ui/cn), replaces `clsx` + `tailwind-merge` in `src/lib/utils.ts`.
- `next-themes`, required by the `sonner` component (also used for the dark theme in `01-design-system`).
