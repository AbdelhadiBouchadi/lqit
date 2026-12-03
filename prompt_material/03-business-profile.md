# 03-business-profile — onboarding: website → AI draft → edit

**Branch:** `feat/03-business-profile` (fixes: `fix/03-business-profile`) · **Prompt file:** `03-business-profile.md` · **Depends on:** `02-auth` · **Next:** `04-icps`

## 0. Before the agent starts (the human does this)

1. `02-auth` merged, CI green. `git switch -c feat/03-business-profile` from `main`.
2. Create the free AI keys if not done (**never add billing or a card**): Google AI Studio key, Groq key, OpenRouter key. Put in `.env.local`: `GOOGLE_GENERATIVE_AI_API_KEY`, `GROQ_API_KEY`, `OPENROUTER_API_KEY`. Same in the Trigger.dev project's **dev** environment variables (tasks run there, not on Vercel). Check the Gemini key answers from Morocco (AI Studio playground).
3. Run `pnpm trigger:dev` in a second terminal while testing.

## 1. Goal

A new user pastes their website; a Trigger.dev task reads up to 5 public pages and drafts the business profile with a free model; the user corrects it and saves. Also `/entreprise` to edit it later. This branch creates the **`agent` slice** (models with the free fallback chain, page fetching, HTML-to-text) that `04` and `05` reuse.

## 2. Read first

`AGENTS.md`, `docs/05-ai-agent.md` (all), `docs/11-zero-cost.md`, `docs/00-checklist.md`, `docs/04-slice.md`, `docs/01-database.md`, `docs/03-trpc.md` §6. Designs: `prompt_material/03-business-profile/` and «Profil d'entreprise» in `design/lqit-screens-v1.html`.

**Context7 / installed-docs checks:** AI SDK 7 `generateText` + `Output.object` and the mock model in `ai/test` (`node_modules/ai/docs/`); `@ai-sdk/google`, `@ai-sdk/groq`, `@openrouter/ai-sdk-provider` structured-output support for each model you put in the chain; Trigger.dev 4 `schemaTask`, `queue`, `metadata`, `tasks.trigger` with `publicAccessToken`, `useRealtimeRun` (`node_modules/@trigger.dev/sdk/skills/`); nuqs 2 `parseAsStringLiteral` + `urlKeys`; Base UI combobox/chips.

**Built in `01-design-system`, use as is** (`docs/06-ui.md` §9): confirmations through `useConfirm` (`if (await confirm()) …`) and every modal through `ResponsiveDialog`; lists through the shared `DataTable` (TanStack Table **v9**, row selection only: sorting, filtering and paging stay server-side in the URL); `PageHeader`, `EmptyState`/`ErrorState`/`LoadingState`, `ScoreBadge`, `FoundMarker`, `Stat`, `RelativeTime`, `OsmAttribution`, `CommandSelect`. Don't rebuild any of them.

**Shell and routes for this branch:** pass the company name from `dashboard.getSummary` to the sidebar header. `/entreprise`: add `src/app/(dashboard)/@breadcrumb/entreprise/page.tsx` («Mon entreprise») and **remove `/entreprise` from `UNBUILT_ROUTES`** in `modules/dashboard/constants.ts` so its nav link prefetches again. `/bienvenue` lives in the `(onboarding)` group, outside the shell: no breadcrumb.

## 3. Data model (refines `02-architecture-plan.md` §4 to match the approved screen)

`business_profiles` — one per user (unique `user_id`):

| Column                                   | Type                                                                 | Notes                                                                                                 |
| ---------------------------------------- | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `id`, `userId`, `createdAt`, `updatedAt` | conventions                                                          | `userId` cascade, unique                                                                              |
| `websiteUrl`                             | text, nullable                                                       | null when filled by hand                                                                              |
| `companyName`                            | text, nullable                                                       | «Nom de l'entreprise»                                                                                 |
| `offer`                                  | text, nullable                                                       | «Ce que vous vendez»                                                                                  |
| `currentCustomers`                       | text, nullable                                                       | «Vos clients aujourd'hui»                                                                             |
| `strengths`                              | jsonb `string[]`                                                     | «Points forts», chips, max 8                                                                          |
| `serviceArea`                            | jsonb `CityKey[]`                                                    | «Zone desservie»; city keys from `MOROCCO_CITIES` (below); default for new ICPs                       |
| `aiFields`                               | jsonb `ProfileField[]`                                               | fields still carrying «Proposé par l'IA»; a field leaves the list when the user edits it              |
| `sourcePages`                            | jsonb `{ url, excerpt, fetchedAt }[]`                                | «Pages lues»; excerpt = the sentence the AI used                                                      |
| `draftStatus`                            | pgEnum `profile_draft_status`: `idle`, `drafting`, `ready`, `failed` |                                                                                                       |
| `draftRunId`                             | text, nullable                                                       | Trigger.dev run id                                                                                    |
| `draftError`                             | text, nullable                                                       | a message **key** (`errors.profile.unreachable`, `…timeout`, `…robotsBlocked`, `…noText`, `…aiQuota`) |
| `draftedAt`, `confirmedAt`               | timestamptz, nullable                                                | `confirmedAt` set by «Enregistrer et continuer»: onboarding done                                      |

The removed sketch columns (`summary`, `differentiators`) are replaced by the fields above. `src/lib/morocco-cities.ts`: `MOROCCO_CITIES` = `{ key, labelKey, lat, lon }[]` for at least Casablanca, Rabat, Salé, Mohammedia, Tanger, Marrakech, Fès, Agadir, Meknès, Kénitra, Tétouan, Oujda, El Jadida (used again in `04` for the Overpass radius).

Seed: Atlas Emballage (the design's sample) for the seed user, plus one profile filled by hand.

## 4. Agent slice (`src/modules/agent/server/`, server-only)

| File                       | Content                                                                                                                                                                                                                                                                                                    |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `models.ts`, `generate.ts` | `docs/05-ai-agent.md` §2. `generateStructured` returns `{ output, usage, provider, fellBack }`. Fallback decision logic is a pure function, unit-tested                                                                                                                                                    |
| `lib/fetch-page.ts`        | `fetch` with `AbortSignal.timeout(15_000)`, UA `Lqit/1.0 (+${NEXT_PUBLIC_APP_URL})`, 1 MB cap, HTML only, `robots.txt` checked (small parser, cached per run)                                                                                                                                              |
| `lib/html-to-text.ts`      | Strip scripts/styles/nav/footer, keep headings and paragraphs, collapse whitespace, cut at `MAX_PAGE_CHARS`. Pure, unit-tested with fixtures                                                                                                                                                               |
| `lib/pick-pages.ts`        | From the home page's same-domain links, pick up to 4 more by French/English keywords (`a-propos`, `about`, `qui-sommes-nous`, `produits`, `services`, `offre`, `contact`, `livraison`). Pure, unit-tested                                                                                                  |
| `prompts/draft-profile.ts` | English instructions asking for French output; page text delimited and marked untrusted                                                                                                                                                                                                                    |
| `draft-profile.ts`         | `draftBusinessProfile({ pages })` → one `draft` call → `businessProfileDraftSchema` (in `business-profile/schemas.ts`): `companyName`, `offer`, `currentCustomers`, `strengths[]` (≤6), `serviceArea` (city keys from the allow-list only), `evidence[]` (`{ url, excerpt }`, the quote behind each field) |

## 5. Task `src/trigger/draft-business-profile.ts`

`schemaTask` `{ userId }`, queue `ai` (concurrency 1), `maxDuration` 120. Steps: fetch home → pick pages → fetch them one at a time → draft → save. After each page: `metadata.append("pages", { path, ms })` so the reading screen lists them live. Saves the draft into the user's row (scoped by `userId`), sets `draftStatus = "ready"`, `aiFields` = every drafted field, `draftedAt`. On failure: `draftStatus = "failed"` and the matching `draftError` key. Home page unreachable in 15 s ⇒ `errors.profile.timeout`.

## 6. Procedures (`business-profile/server/procedures.ts`), all `protectedProcedure`

- `get` → the user's profile or `null`.
- `draftFromUrl({ websiteUrl })` → normalise to `https://` + host, upsert the row with `draftStatus = "drafting"`, trigger the task, store `draftRunId`, return `{ runId, publicAccessToken }`. Refuses while a draft is already `drafting` (`CONFLICT`).
- `getLiveToken()` → a fresh read-only token for the current `draftRunId` if still `drafting`, else `null` (a reloaded reading screen re-subscribes).
- `update(businessProfileFormSchema)` → saves, recomputes `aiFields` (a field whose value changed from the draft leaves the list: compare on the server, never trust the client), sets `confirmedAt` if null.
- `startManual()` → upsert an empty row with `draftStatus = "idle"`, `aiFields = []`.

And the shell router **`dashboard.getSummary`** (new, `modules/dashboard/server/procedures.ts`): `{ companyName }` for now. Later branches add their counts to it. `(dashboard)/layout.tsx` prefetches it when there's a session; `AppSidebar` reads it with `useQuery` and the same options, and shows the company name under «Lqit».

**Realtime:** `draft-progress.tsx` is the second (and last) component allowed to use `useRealtimeRun` (`docs/05-ai-agent.md` §6 is updated to say so). It unsubscribes on completion and invalidates `businessProfile.get`.

## 7. Screens and routes

| Route                                  | Files                                                                                                                     | Spec                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/bienvenue?etape=site\|profil\|cible` | `src/app/(onboarding)/layout.tsx` → `modules/business-profile/ui/onboarding-shell.tsx`; `(onboarding)/bienvenue/page.tsx` | **New route group** without the sidebar: header with lockup left, 3-step stepper centred («Votre site», «Votre profil», «Premier profil cible»), «Se déconnecter» right. `etape` parsed with nuqs (`parseAsStringLiteral(["site","profil","cible"])`, default `site`). The page prefetches `businessProfile.get` and renders `OnboardingView`, which picks the step. A confirmed profile visiting `/bienvenue` without `etape=cible` is sent to `/recherches`                                                                                                                                                                                                                                                                                                                                            |
| step `site`                            | `website-step.tsx`                                                                                                        | `step-1-website.png`: «Commençons par votre site web», `https://` prefixed input, «Analyser», hint «Accueil, à propos, produits : 5 pages au maximum, environ 20 secondes.», link «Pas de site ? Remplir à la main». While `drafting`: `step-1-reading.png` (list of pages with a check and elapsed seconds, the current one with a spinner, then «Rédaction du profil»; «Gardez la page ouverte, c'est presque fini.»). On `failed`: `step-1-unreadable.png` (destructive alert with the mapped message, «Réessayer» + «Remplir à la main»). On `ready` ⇒ `etape=profil`                                                                                                                                                                                                                                |
| step `profil`                          | `profile-form.tsx` + `source-pages-panel.tsx`                                                                             | `step-2-profile.png`: title «Voici ce que nous avons compris», form left, «Pages lues» panel right (quote per page, «4 pages, il y a 1 min», info note «Seules des pages publiques sont lues. Rien n'est envoyé à l'IA en dehors de leur texte.»). Each field in `aiFields` shows the `ai` badge «Proposé par l'IA» next to its label, removed **as soon as the user types in it** (client) and for good after save (server). Points forts and Zone desservie are chip inputs (zone: `MOROCCO_CITIES` combobox). «Changer de site» → `etape=site`. «Enregistrer et continuer» → `update`, toast «Profil enregistré», then `etape=cible` (**built in `04-icps`**; until then go to `/recherches`, marked `TODO(04)`). Manual mode: same form, empty, no badges, the panel replaced by a short explanation |
| `/entreprise`                          | `(dashboard)/entreprise/page.tsx`, `ui/views/business-profile-view.tsx`                                                   | **No separate design**: reuse the step-2 layout inside the shell, `PageHeader` «Mon entreprise» with description «Ce profil guide vos profils cibles et la notation de chaque lead.», actions «Relire le site» (re-draft, `useConfirm` first: it overwrites fields still marked IA) and the form's «Enregistrer». Say in your reply that this screen was derived, so the human reviews it. Nav item «Mon entreprise» active                                                                                                                                                                                                                                                                                                                                                                              |

Breadcrumb slot pages for `/entreprise`. Add `/bienvenue` and `/entreprise` to `proxy.ts` (already in the matcher from `02`); set `AUTH_SIGN_UP_REDIRECT` to `/bienvenue`.

## 8. Must NOT

No ICP code (step 3 is `04`), no Overpass, no call to a model or a website from a procedure or a page render, no paid model, no model id outside `models.ts`, no personal data sent to the model (only the pages' public text).

## 9. Acceptance

**Agent checks**

1. `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, `pnpm test:e2e` clean.
2. Unit: `html-to-text`, `pick-pages`, fallback decision (429 ⇒ next, 400 ⇒ stop, chain exhausted ⇒ quota error), `aiFields` recomputation, URL normalisation. Model calls mocked with `ai/test`.
3. E2E (database secret present): sign-up lands on `/bienvenue`; «Remplir à la main» → fill → save → `/recherches` and the sidebar shows the company name. The AI path is not run in CI.
4. Migration generated, read and applied to `dev` (Abdelhadi commits it with `schema.ts`); seed idempotent.
5. Invalidations listed for `draftFromUrl`, `update`, `startManual` (at least `businessProfile.get`, `dashboard.getSummary`).

**Only the human can check**

1. With `pnpm trigger:dev` running, analyse a real Moroccan site: pages appear one by one, the draft arrives in about 20 s, quotes match the pages. Screens match the four PNGs.
2. An unreachable URL shows the «Site illisible» state.
3. Trigger.dev dashboard: one model call per draft, run on the `ai` queue; usage stays inside the free tier.
4. `/entreprise` (derived screen) is acceptable or needs a design round.

## 10. Hand-off to Abdelhadi (he does all version control)

Never run a git or gh write command (the hook blocks them; AGENTS.md §4 rule 10). When the done checklist passes, **stop and tell Abdelhadi the branch is ready to commit**, with:

1. `git status --short` and `git diff --stat` output.
2. The changed files grouped into the commits below, each with its suggested message (migrations always in the same commit as `schema.ts`).
3. The done checklist as Markdown, ready to paste into his PR description.

Abdelhadi stages, commits, pushes, opens the PR and merges himself.

Suggested commit messages: `feat(db): business_profiles` → `feat(agent): free model chain and page fetching` → `feat(trigger): draft-business-profile task` → `feat(business-profile): procedures and onboarding` → `feat(business-profile): /entreprise` → `feat(dashboard): getSummary with company name`.
