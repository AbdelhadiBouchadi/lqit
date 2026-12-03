# 00-foundation — scaffold, plumbing, guardrails

**Branch:** `feat/00-foundation` (fixes: `fix/00-foundation`) · **Prompt file:** `00-foundation.md` · **Depends on:** nothing · **Next:** `01-design-system`

## 0. Before the agent starts (the human does this)

1. Create the accounts/projects, **free plans only, and never enter a card** (`docs/11-zero-cost.md`; if a sign-up asks for one, stop and tell Claude in the project): **Neon** Free (project `lqit`, region closest to Morocco, e.g. `aws-eu-central-1`; create a `dev` branch), **Trigger.dev** Free (project `lqit`), **GitHub** repo `lqit` (private), **Vercel** Hobby (link later, §8), **Context7** free key. AI keys are needed from `03-business-profile` on, but can be made now: **Google AI Studio** API key (no billing account; check the key works from Morocco), **Groq** free key, **OpenRouter** free key (never buy credits).
2. Install Node 24 LTS and enable Corepack (`corepack enable`).
3. Make an empty folder `lqit/`, copy into it the contents of the planning `app-kit/` folder (`AGENTS.md`, `CLAUDE.md`, `.mcp.json`, `.claude/`, `docs/`, `design/`, `prompt_material/`) and the planning `brand/` folder as `brand/`.
   **Check the dot-files survived the copy:** `ls -a lqit` must show `.mcp.json` and `.claude/`. Downloads and Finder can drop the leading dot or hide the file; if you see `mcp.json`, rename it to `.mcp.json` (Claude Code only loads that name, otherwise none of the eight MCP servers start).
4. **Version control is yours from the first command** (Claude Code never runs git writes). In `lqit/`:
   ```bash
   git init -b main
   git add . && git commit -m "chore: agent kit"
   git remote add origin git@github.com:<you>/lqit.git   # the empty private repo from step 1
   git push -u origin main
   git switch -c feat/00-foundation
   ```
5. Export the MCP secrets in your shell profile (not in the repo): `CONTEXT7_API_KEY`, `GITHUB_PERSONAL_ACCESS_TOKEN`.
6. Start Claude Code in `lqit/` and give it this file.

Values the agent will ask you to put in `.env.local` (it may not read or write that file): `DATABASE_URL` (Neon `dev` branch, pooled), `DATABASE_URL_UNPOOLED` (same branch, direct), `TRIGGER_SECRET_KEY` (dev key), `NEXT_PUBLIC_APP_URL=http://localhost:3000`. Later branches add `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` (02), `GOOGLE_GENERATIVE_AI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY` (03), `OVERPASS_URL`, `OVERPASS_USER_AGENT`, `DAILY_RUN_CAP_PER_USER`, `DAILY_RUN_CAP_GLOBAL` (05).

## 1. Goal

A Next.js 16 app that boots, typechecks, lints, builds and passes a Playwright smoke test, with every piece of plumbing the feature branches rely on: tRPC v11 with server prefetch and hydration, Drizzle + Neon with the committed-migration workflow, next-intl in French, nuqs, Trigger.dev wired, the brand's icons, CI, and the agent tooling (hooks, skills, MCPs) verified working. **Everything runs on free plans with no card** (AGENTS.md rule 12). **No feature, no auth, no designed UI**: the only page is a plain French placeholder that proves the hydration flow.

## 2. Read first

`AGENTS.md`, then `docs/11-zero-cost.md`, `docs/09-versions.md`, `docs/03-trpc.md`, `docs/01-database.md`, `docs/08-i18n.md`, `docs/07-testing.md`, `docs/10-agent-tooling.md`.

**Context7 / installed-docs checks required before writing each part** (state in your reply which you checked): `create-next-app` options (`node_modules/next/dist/docs/01-app/03-api-reference/06-cli/create-next-app.md` after scaffolding), tRPC v11 TanStack React Query setup (`/trpc/trpc`), `@t3-oss/env-nextjs` with Zod 4, TanStack Query v5 SSR/hydration, Drizzle + Neon HTTP + drizzle-kit migrate, next-intl 4 "without i18n routing", nuqs 2 Next.js app adapter, shadcn 4 CLI `init` for Next + Tailwind v4, Trigger.dev 4 `init` + `trigger.config.ts` (`node_modules/@trigger.dev/sdk/skills/trigger-getting-started/`), Playwright `webServer`, ESLint 10 flat config with `eslint-config-next`, Vitest 5 config for Next + path aliases.

## 3. Scaffold (into a temp folder, then merge)

`create-next-app` refuses a non-empty folder, and the kit is already here.

```bash
pnpm create next-app@16.4.6 .scaffold --ts --eslint --tailwind --app --src-dir \
  --import-alias "@/*" --turbopack --no-react-compiler --no-cache-components \
  --no-agents-md --no-agent-feedback --use-pnpm --disable-git --skip-install
node -e "require('fs').cpSync('.scaffold', '.', { recursive: true, force: false, errorOnExist: false })"
node -e "require('fs').rmSync('.scaffold', { recursive: true, force: true })"
```

- `--no-cache-components`: deliberate, see `docs/03-trpc.md` §7. If the flag name differs in 16.4.6, check `--help` and the bundled docs; don't guess.
- Keep our `AGENTS.md`/`CLAUDE.md` (copy did not overwrite them). The first `next dev` fills the managed Next.js block at the end of `AGENTS.md`; list it for Abdelhadi to commit.
- `package.json`: `"packageManager": "pnpm@12.25.1"`, `"engines": { "node": ">=24 <25" }`, `"type": "module"` (settled in the first run: every tool passes with it, and Vitest warns without it).
- `.nvmrc` = `24`. pnpm 12 settings in `pnpm-workspace.yaml` (`saveExact: true`, `allowBuilds`), not `.npmrc` (`docs/09-versions.md`).
- Tailwind v4 through PostCSS (`postcss.config.mjs`, `@tailwindcss/postcss`), replacing the Turbopack-only loader `create-next-app` 16.4 sets up.
- `shadcn init` writes into the first `globals.css` it finds, which can be `brand/tokens/globals.css`: check `git diff brand/` afterwards and restore it if touched.
- Install exact versions from `docs/09-versions.md`. TypeScript **6.0.x**, not 7.
- `tsconfig.json`: `strict: true`, `noUncheckedIndexedAccess: true`, `@/*` → `./src/*`.
- `next.config.ts`: `typedRoutes: true`, `devIndicators: false`, wrapped with the next-intl plugin. No `cacheComponents`.
- `.gitignore` covers `.env*` except `.env.example`, `.next`, `playwright-report`, `test-results`, `.trigger`.
- `.env.example` with every variable name the whole v1 will use (including the later AI, Overpass and cap variables above, marked with their branch), a comment each, no values.

## 4. Plumbing to build

| Area             | Files                                                                                                                                                                                                                                                       | Spec                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Constants        | `src/constants.ts`                                                                                                                                                                                                                                          | `docs/04-slice.md` §8                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Env              | `src/env.ts`, `.env.example`                                                                                                                                                                                                                                | `@t3-oss/env-nextjs` + Zod: server `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `TRIGGER_SECRET_KEY`; client `NEXT_PUBLIC_APP_URL`; `emptyStringAsUndefined: true`; `skipValidation` only when `SKIP_ENV_VALIDATION` is set (CI lint job). Later branches add their variables here. Imported once from `next.config.ts` so a bad env fails the build. Lint rule against `process.env` elsewhere (`docs/07-testing.md` §4)                               |
| Database         | `src/database/index.ts`, `src/database/schema.ts` (empty export for now, a header comment on conventions), `src/database/seed.ts` (idempotent no-op skeleton), `drizzle.config.ts`, scripts `db:generate`, `db:migrate`, `db:check`, `db:studio`, `db:seed` | `docs/01-database.md`. **No `db:push` script.** Prove the workflow: generate and apply an initial migration that only creates nothing harmful (e.g. `CREATE EXTENSION IF NOT EXISTS pg_trgm;` as a custom migration, useful later for fuzzy company search). `drizzle/` is listed for Abdelhadi to commit                                                                                                                                           |
| DB errors        | `src/lib/db-errors.ts`                                                                                                                                                                                                                                      | `isUniqueViolation(error)` (Postgres `23505`), unit-tested                                                                                                                                                                                                                                                                                                                                                                                          |
| tRPC             | `src/trpc/init.ts`, `query-client.ts`, `server.tsx`, `client.tsx`, `routers/_app.ts`, `routers/health.ts`, `src/app/api/trpc/[trpc]/route.ts`                                                                                                               | `docs/03-trpc.md` §1–5. superjson both sides. Context has the session slot ready for `02-auth`; `protectedProcedure` defined, unused                                                                                                                                                                                                                                                                                                                |
| i18n             | `src/i18n/request.ts`, `src/i18n/formats.ts`, `src/messages/fr.json`, `src/global.d.ts`, `src/hooks/use-error-message.ts`                                                                                                                                   | `docs/08-i18n.md`. `fr.json` holds `app`, `errors.generic`, `errors.auth.sessionExpired`, `validation.required`, `validation.tooLong`, `home.*`                                                                                                                                                                                                                                                                                                     |
| Root layout      | `src/app/layout.tsx`                                                                                                                                                                                                                                        | `<html lang="fr">`, providers inside `<body>`: `NextIntlClientProvider > NuqsAdapter > TRPCReactProvider`, `Toaster`. Metadata from `getTranslations` (title «Lqit», French description). Temporary system fonts; brand fonts arrive in `01-design-system`                                                                                                                                                                                          |
| Placeholder page | `src/app/page.tsx` + `src/modules/home/ui/views/home-view.tsx`                                                                                                                                                                                              | Follows the page pattern exactly: prefetch `health.check`, `HydrationBoundary > Suspense > ErrorBoundary > HomeView`. The view shows a French sentence and the server time from `health`, formatted with `useFormatter`. Plain, unstyled beyond defaults: this is plumbing, not a design                                                                                                                                                            |
| shadcn           | `components.json`, `src/components/ui/` (`button`, `sonner` only), `src/lib/utils.ts`                                                                                                                                                                       | `pnpm dlx shadcn@4.23.1 init --base base --preset base-nova --no-rtl` (check the exact flags with `--help` first). The resulting `components.json` must match DentaFlow's: `"style": "base-nova"`, `rsc: true`, `tsx: true`, `cssVariables: true`, `iconLibrary: "lucide"`, `rtl: false`, aliases `components`/`utils`/`ui`/`lib`/`hooks` under `@/`. No `@radix-ui/*` or `vaul` in `package.json`. Theme tokens are replaced in `01-design-system` |
| Brand icons      | `src/app/favicon.ico`, `icon.svg`, `apple-icon.png`, `opengraph-image.png` + `.alt.txt`, `manifest.ts`; `public/icons/*`                                                                                                                                    | Copy from `brand/` per `brand/README.md`, unchanged. Delete the scaffold's default `favicon.ico` and the sample SVGs in `public/`                                                                                                                                                                                                                                                                                                                   |
| nuqs             | adapter in layout                                                                                                                                                                                                                                           | `nuqs/adapters/next/app`                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Trigger.dev      | `trigger.config.ts`, `src/trigger/health-check.ts`                                                                                                                                                                                                          | `pnpm dlx trigger.dev@4.9.1 init` (the human logs in when asked), `dirs: ["./src/trigger"]`, `maxDuration` set. One `health-check` task that logs and returns `{ ok: true }`. Tested by the human with `pnpm dlx trigger.dev@4.9.1 dev` (§8). Scripts `trigger:dev`                                                                                                                                                                                 |
| Lint             | `eslint.config.mjs`                                                                                                                                                                                                                                         | `docs/07-testing.md` §4, including `react/jsx-no-literals` and the restricted imports. `globalIgnores` covers `.claude/**` and `.agents/**` (installed skills bundle third-party scripts). `lint` = `eslint . --max-warnings=0`                                                                                                                                                                                                                     |
| Unit tests       | `vitest.config.ts`, `src/lib/db-errors.test.ts`, `src/i18n/messages.test.ts`                                                                                                                                                                                | The messages test fails if `fr.json` has an empty value or a key referenced by `errors.*` is missing                                                                                                                                                                                                                                                                                                                                                |
| E2E              | `playwright.config.ts`, `e2e/smoke.spec.ts`                                                                                                                                                                                                                 | `docs/07-testing.md` §3, points 1–3                                                                                                                                                                                                                                                                                                                                                                                                                 |
| CI               | `.github/workflows/ci.yml`                                                                                                                                                                                                                                  | `docs/07-testing.md` §5                                                                                                                                                                                                                                                                                                                                                                                                                             |

## 5. What this branch must NOT do

No Better Auth (that's `02-auth`), no tables beyond the initial migration, no sidebar or app shell (`01-design-system`), no design tokens beyond the shadcn defaults, no AI SDK install yet (`03-business-profile`), no Overpass client yet (`05-lead-searches`), and no paid service of any kind.

## 6. Agent tooling check

1. Confirm the hook works: run `pnpm drizzle-kit push --help`, `git commit --allow-empty -m test` and `gh pr list` (allowed) vs `gh pr create` (blocked), and try to create `src/middleware.ts`. Paste the block messages. `git status` must still work.
2. Confirm `/mcp` lists all eight servers from `.mcp.json`. For each one that needs the human (sign-in to Neon, Vercel, GitHub, Trigger.dev), say so instead of claiming it works.
3. Confirm the project skills load: `new-module` and `new-trpc-procedure` appear in the skill list.

## 7. Skills and MCP install (the human runs these; the agent writes them into the reply as a checklist)

**Skills**

- `frontend-design`: in Claude Code, `/plugin` → Anthropic's official marketplace → install `frontend-design` at project scope.
- `impeccable`: **review its installer before running it** (it adds hooks and downloads a native binary). Install at project scope only after reading what it changes in `.claude/settings.json`; make sure its hooks don't replace `guard.mjs`. Abdelhadi commits the resulting settings diff on its own.
- `french-copy-quality`: from Abdelhadi's skills; if it isn't available in Claude Code, copy its folder into `.claude/skills/french-copy-quality/`.
- Not installed here: `design-taste-frontend` (landing-site project only).

**MCP servers** (`.mcp.json` is committed; approve each on first start)

- `shadcn`, `next-devtools`, `playwright`, `trigger`: run locally through `pnpm dlx`, nothing to sign in except Trigger.dev (`pnpm dlx trigger.dev@4.9.1 login`).
- `context7`: needs `CONTEXT7_API_KEY` in your shell.
- `neon`, `vercel`: OAuth on first use (`/mcp` → authenticate).
- `github`: needs `GITHUB_PERSONAL_ACCESS_TOKEN` (fine-grained, this repo only, **read-only**: contents, pull requests, actions. The agent only reads PRs and CI; Abdelhadi does every write).

## 8. Acceptance

**What the agent checks** (paste the output summary)

1. `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, `pnpm test:e2e` all clean.
2. `pnpm db:generate` reports no pending changes; `drizzle/` contains the initial migration (uncommitted until Abdelhadi commits it); `pnpm db:check` clean.
3. The smoke test proves zero `/api/trpc` requests on first paint of `/`.
4. `grep -rn "middleware.ts\|@trpc/react-query\|db:push\|cacheComponents" src package.json next.config.ts` returns nothing.
5. CI workflow file valid (`actionlint` if available, else say it wasn't run).
6. Hook and skills check from §6 done.

**What only the human can check** (state these, never claim them)

1. After you commit and push `00-foundation`, CI is green on it.
2. `pnpm dev` shows the French placeholder with the server time, the Lqit favicon in the tab, and no errors in the console.
3. `pnpm trigger:dev` starts and the `health-check` task runs from the Trigger.dev dashboard test page.
4. The Neon `dev` branch has the `pg_trgm` extension and the `__drizzle_migrations` table.
5. All eight MCP servers connect in `/mcp`.
6. The Vercel project (Hobby, no card) is linked to the repo (Node 24.x, env vars set) and the preview deploy of this branch builds on `*.vercel.app`.
7. No account created for this branch asked for a card.

## 9. Hand-off to Abdelhadi (he does all version control)

Never run a git or gh write command (the hook blocks them; AGENTS.md §4 rule 10). When the done checklist passes, **stop and tell Abdelhadi the branch is ready to commit**, with:

1. `git status --short` and `git diff --stat` output.
2. The changed files grouped into the commits below, each with its suggested message (migrations always in the same commit as `schema.ts`).
3. The done checklist as Markdown, ready to paste into his PR description.

Abdelhadi stages, commits, pushes, opens the PR and merges himself.

Suggested commit messages: `chore: scaffold next 16.4` → `chore: tooling (eslint, vitest, playwright, ci)` → `feat(db): drizzle + neon with committed migrations` → `feat(trpc): v11 setup with prefetch and hydration` → `feat(i18n): next-intl in french` → `chore(brand): app icons and manifest` → `chore(trigger): trigger.dev setup`.
