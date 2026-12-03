# 07-demo-and-limits — public demo account, quota guards, cap tuning

**Branch:** `feat/07-demo-and-limits` (fixes: `fix/07-demo-and-limits`) · **Prompt file:** `07-demo-and-limits.md` · **Depends on:** `06-leads` · **Next:** v1 release, then the landing-site project

## 0. Before the agent starts (the human does this)

1. `06` merged, CI green, `git switch -c feat/07-demo-and-limits`.
2. Choose the demo password (long, random; it will be public in the client bundle, which is fine for a read-mostly public account). `.env.local`, Vercel and the Trigger.dev environments: `DEMO_ACCOUNT_EMAIL=demo@lqit.app`, `NEXT_PUBLIC_DEMO_ACCOUNT_EMAIL=demo@lqit.app`, `NEXT_PUBLIC_DEMO_ACCOUNT_PASSWORD=…`.

## 1. Goal

A visitor clicks «Explorer la démo, sans compte» and lands in a complete, believable account (Atlas Emballage, three profils cibles, finished searches, ~80 leads with evidence) **without ever spending a free AI or Overpass request**. Real accounts keep their daily caps, and the numbers from real runs are used to confirm the caps. Every demo screen invites the visitor to create a free account.

## 2. Read first

`AGENTS.md`, `docs/02-auth.md` §6, `docs/05-ai-agent.md` §7, `docs/11-zero-cost.md`, `docs/01-database.md` §6. Designs: `prompt_material/07-demo-and-limits/` and «États partagés» + the «Compte démo» variant of «Nouvelle recherche» in `design/lqit-screens-v1.html`.

**Context7 checks:** Trigger.dev 4 `schedules.task` (cron, timezone) and the free plan's schedule limit (if schedules need a paid plan, stop and say so); Better Auth `signIn.email` from the client.

**Built in `01-design-system`, use as is** (`docs/06-ui.md` §9): confirmations through `useConfirm` (`if (await confirm()) …`) and every modal through `ResponsiveDialog`; lists through the shared `DataTable` (TanStack Table **v9**, row selection only: sorting, filtering and paging stay server-side in the URL); `PageHeader`, `EmptyState`/`ErrorState`/`LoadingState`, `ScoreBadge`, `FoundMarker`, `Stat`, `RelativeTime`, `OsmAttribution`, `CommandSelect`. Don't rebuild any of them.

**Shell for this branch:** the demo banner goes in `SiteHeader`'s banner slot; `nav-quota` gets a demo variant («Démo» badge) through its props. No new route, so no breadcrumb page.

## 3. Demo identity

- `src/lib/demo.ts` (server-only): `isDemoUser(user) = user.email === env.DEMO_ACCOUNT_EMAIL`. No `isDemo` column, no role (declared choice: one env value, nothing to migrate).
- `dashboard.getSummary` gains `isDemo`.
- **Blocked for the demo** (each throws `FORBIDDEN` with `errors.demo.readOnlyAction`, checked first in the procedure): `leadSearches.create`, `businessProfile.draftFromUrl`, `icps.suggest`. Everything that spends a free quota is blocked; everything else (statuses, edits, deletes, CSV) stays allowed so the visitor can try the pipeline.
- **Nightly reset:** Trigger.dev scheduled task `reset-demo` at 04:00 `Africa/Casablanca`: deletes the demo user's domain rows and re-runs the demo part of the seed. The demo is never more than a day off its seeded state.

## 4. Seed (`src/database/seed.ts`, demo section)

Idempotent, fixed ids, the demo user created through Better Auth's server API (hashed password from env), then: the Atlas Emballage business profile (with source pages), the three profils cibles and two suggestions from `04`, four finished searches (three `completed`, one `failed`), realistic progress JSON and usage counters for each (≤ 10 AI requests per 20 leads), ~80 leads across all statuses and score bands with evidence, criteria and `found` events, a few status changes in the history. All companies fictitious, `.ma` domains, `+212` numbers that are clearly fake (`00 00 00`). `pnpm db:seed:demo` runs only this section (for production); like `db:seed`, its script uses `tsx --env-file-if-exists=.env.local --conditions=react-server` (`docs/01-database.md` §2).

## 5. Screens

| Where                    | Spec                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/connexion`             | `sign-in-demo-button.png`: under «Se connecter», a divider «ou» and the outline button «👥 Explorer la démo, sans compte». It signs in with the public demo credentials through `authClient.signIn.email`, with the same pending state as the form, then `/recherches`. No proxy or route exception                                                                                                                                                                            |
| Every `(dashboard)` page | `demo-banner.png`: a full-width banner under the header bar (the slot from `01`), cobalt tint, not dismissible: «Compte de démonstration. Vous voyez des recherches déjà terminées ; le lancement de nouvelles recherches est désactivé.» + «Créer un compte gratuit» (→ sign-out then `/inscription`, through `useSignOut` with a redirect override). Sidebar user row shows «DE», «Compte démo», the demo e-mail; the quota card shows the «Démo» badge instead of «1 sur 3» |
| `/recherches/nouvelle`   | `new-search-demo.png`: the form works, the recap shows a cobalt info alert «Désactivé sur le compte démo. Créez un compte gratuit pour lancer vos propres recherches.», «Lancer la recherche» disabled, plus an outline «Créer un compte gratuit» under it                                                                                                                                                                                                                     |
| Other blocked actions    | «Suggérer avec l'IA», «Relire le site», «Relancer», «Analyser» are disabled with a tooltip carrying the same sentence (derived from the launch design; say so in the PR)                                                                                                                                                                                                                                                                                                       |

## 6. Limits and usage

- Caps stay as built in `05`: `DAILY_RUN_CAP_PER_USER` (3) and `DAILY_RUN_CAP_GLOBAL` (30), failed runs excluded, day boundary Africa/Casablanca.
- Script `pnpm usage:report` (`scripts/usage-report.ts`, run with the same `tsx` flags as `db:seed`, reads through `db`, prints a table): per completed run over the last 30 days, average and p90 of `aiRequests`, tokens, `overpassRequests`, `pagesFetched`, duration, plus providers used and fallback count. The PR description includes its output from the `dev` branch and a recommendation: keep or change the caps, checked against the free limits in `docs/11-zero-cost.md` (Gemini Flash-Lite ~500/day ⇒ 30 runs × ≤ 10 calls = 300 leaves room for drafts and suggestions; Trigger.dev $5/month compute).
- AI quota exhaustion message for the user (from `05`) is reviewed for tone with `french-copy-quality`.
- `docs/11-zero-cost.md` gets a dated line with the measured averages.

## 7. Release checklist (in the PR description, done by the human)

Production Neon branch migrated and seeded by passing its URLs inline (`DATABASE_URL_UNPOOLED=<prod direct> pnpm db:migrate`, then `DATABASE_URL=<prod pooled> pnpm db:seed:demo`; a variable already set in the shell wins over `.env.local`), Trigger.dev **prod** environment deployed (`pnpm dlx trigger.dev@4.9.1 deploy`) with its env vars, `reset-demo` schedule active, Vercel production env vars set, the demo button works on `*.vercel.app`.

## 8. Must NOT

No exemption for the demo in `proxy.ts`, no demo flag the client can set, no paid scheduler, no live run for the demo under any path, no real business data in the seed.

## 9. Acceptance

**Agent checks**

1. Done checklist clean.
2. Unit: `isDemoUser`; each blocked procedure refuses the demo with `FORBIDDEN` and the key (procedure tests with a mocked context).
3. E2E (DB secret): «Explorer la démo» lands on `/recherches` with the banner; the launch button is disabled with the explanation; changing a lead status works; «Créer un compte gratuit» ends on `/inscription` signed out.
4. Seed idempotent (run twice, same counts); `reset-demo` logic tested against the `dev` branch with a dry-run flag.
5. `pnpm usage:report` output pasted.

**Only the human can check**

1. Screens match `demo-banner.png`, `new-search-demo.png`, `sign-in-demo-button.png`.
2. In the Trigger.dev dashboard the demo account never triggers `run-lead-search`, `draft-business-profile` or `suggest-icps`.
3. After a night, the demo is back to its seeded state.
4. The release checklist (§7) done, with no card asked anywhere.

## 10. Hand-off to Abdelhadi (he does all version control)

Never run a git or gh write command (the hook blocks them; AGENTS.md §4 rule 10). When the done checklist passes, **stop and tell Abdelhadi the branch is ready to commit**, with:

1. `git status --short` and `git diff --stat` output.
2. The changed files grouped into the commits below, each with its suggested message (migrations always in the same commit as `schema.ts`).
3. The done checklist as Markdown, ready to paste into his PR description.

Abdelhadi stages, commits, pushes, opens the PR and merges himself.

Suggested commit messages: `feat(seed): demo account` → `feat(demo): guards on quota-spending procedures` → `feat(demo): sign-in button and banner` → `feat(trigger): nightly reset-demo` → `chore(scripts): usage report` → `docs: measured usage and caps`.
