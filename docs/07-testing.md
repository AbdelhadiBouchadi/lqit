# 07 — Testing and the done checklist

## 1. What gets tested, and how

| Kind           | Tool                                                    | What                                                                                                                                                                                                                    | Where                                                                        |
| -------------- | ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Unit           | Vitest 5                                                | Pure logic: dedupe, domain normalisation, score bands, HTML-to-text, prompt builders, OSM tag mapping, Overpass query builder, the AI fallback decision, run caps, Zod schemas (valid and invalid fixtures), CSV export | next to the code: `*.test.ts`                                                |
| Procedure      | Vitest + `createCallerFactory`                          | Tenancy: user B can't read, update or delete user A's rows (`NOT_FOUND`)                                                                                                                                                | `src/modules/<domain>/server/procedures.test.ts`, against a Neon test branch |
| AI and sources | Vitest + `ai/test` mock models + recorded Overpass JSON | Our code around the model and Overpass: schema handling, fallback on 429, partial results. **Never a real model or Overpass call in tests** (they'd spend free quota)                                                   | `src/modules/agent/**`                                                       |
| Smoke (E2E)    | Playwright                                              | The app boots, the main routes render in French, no console errors, the `health` query hydrates without a client fetch                                                                                                  | `e2e/smoke.spec.ts`                                                          |

Not tested automatically: visual match with the design, copy quality. Those are human checks.

## 2. Scripts

```jsonc
"scripts": {
  "dev": "next dev",
  "build": "next build",
  "start": "next start",
  "typecheck": "next typegen && tsc --noEmit", // typegen first: LayoutProps, PageProps and typed routes don't exist on a fresh checkout (CI)
  "lint": "eslint . --max-warnings=0",
  "test": "vitest run",
  "test:watch": "vitest",
  "test:e2e": "playwright test --trace off",
  "check": "pnpm typecheck && pnpm lint && pnpm test && pnpm build"
}
```

## 3. Playwright smoke test (from `00-foundation`)

- `playwright.config.ts`: `webServer` runs `pnpm build && pnpm start` on port 3000 in CI, `pnpm dev` locally (`reuseExistingServer: !process.env.CI`); Chromium only for the smoke; `--trace off` by default, `--trace on` to debug a failure.
- `e2e/smoke.spec.ts` (grows with each branch):
  1. `/` renders, `<html lang="fr">`, the title is the French app title.
  2. The page shows the `health` result rendered by a `useSuspenseQuery` view, and **no request to `/api/trpc` happens on first paint** (`page.on("request")`).
  3. No `console.error` during load.
  4. From `02-auth`: an anonymous visit to a protected route lands on `/connexion`.
- From `02-auth`, specs import `test` and `expect` from `e2e/support/auth.ts`, not from `@playwright/test`. Its `signedIn` fixture signs up a fresh account (`…@e2e.lqit.test`) through Better Auth's API before the test; it skips when there's no database (in CI, `HAS_DATABASE` is false when the `DATABASE_URL` secret is absent). Every test also gets its own `X-Forwarded-For` address, so Better Auth's sign-in/sign-up rate limit (3 per 10 s per IP in production) never trips across parallel tests. `e2e/auth.spec.ts` holds the auth flows.
- Use the Playwright MCP to explore and debug, but the committed spec is the test.

## 4. Lint

`eslint.config.mjs` (flat config) extends `eslint-config-next` (core-web-vitals + typescript) and adds:

- `react/jsx-no-literals` with `noStrings: true`, **`ignoreProps: true`**, allowed strings limited to punctuation, on `src/app/**`, `src/modules/**/ui/**`, `src/components/shared/**`. (`ignoreProps: false` rejects every string attribute, `className` and `role` included, so it can't be used.)
- A separate rule (as built in `00-foundation`) bans literal strings in the user-visible attributes `aria-label`, `title`, `placeholder`, `alt` and `label`: those go through `t()`.
- `no-restricted-imports`: `@trpc/react-query`; `@/database` from any file under `ui/` or `hooks/`; another slice's `server/procedures`.
- `no-restricted-properties` on `process.env` in `src/**` except `src/env.ts` (message: «use `env` from `@/env`»).
- `@typescript-eslint/consistent-type-imports`, `@typescript-eslint/no-explicit-any` as errors.
- `globalIgnores([".claude/**", ".agents/**", …])` alongside the usual build/output folders: skills installed there (e.g. `impeccable`) ship bundled third-party scripts that fail `--max-warnings=0` (CI broke on this on 3 December 2026). Agent tooling is not app code; `guard.mjs` is covered by its own test cases instead.
- `--max-warnings=0`: a warning is a failure.

## 5. CI (GitHub Actions, from `00-foundation`)

`.github/workflows/ci.yml` on pull requests (from any `feat/*` or `fix/*` branch: no branch filter on `pull_request`) and pushes to `main` only (private repos get 2,000 free Actions minutes a month; cache the pnpm store and Playwright browsers): pnpm setup from `packageManager`, Node from `.nvmrc`, `pnpm install --frozen-lockfile`, then typecheck, lint, test, build, and the Playwright smoke (with `pnpm exec playwright install --with-deps chromium`). Secrets the build needs come from repository secrets; tests needing a database use a Neon branch URL secret, and skip cleanly when it's absent.

## 6. The done checklist (copy into every final reply)

**What the agent checked**

- [ ] `pnpm typecheck` clean
- [ ] `pnpm lint` clean, zero warnings
- [ ] `pnpm test` clean
- [ ] `pnpm build` clean
- [ ] `pnpm test:e2e` clean
- [ ] Migrations generated, read, applied to the dev branch, and listed for Abdelhadi to commit with `schema.ts` (if the schema changed)
- [ ] Hand-off: changed files grouped into suggested commits with messages (the agent never commits)
- [ ] Mutation invalidations listed
- [ ] Docs updated if a rule or a pattern changed

**What only the human can check (stated, never claimed)**

- Screens match `prompt_material/<branch>/`
- French reads natively
- First paint makes zero `/api/trpc` calls on prefetched pages
- A second account sees none of the first account's data

When a check fails, re-run only that check while fixing it; run the whole list once at the end.
