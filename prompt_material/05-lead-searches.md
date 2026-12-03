# 05-lead-searches — launch a search, run it in the background, follow it live

**Branch:** `05-lead-searches` · **Depends on:** `04-icps` · **Next:** `06-leads`

## 0. Before the agent starts (the human does this)

1. `04` merged, CI green, `git switch -c 05-lead-searches`.
2. `.env.local` and the Trigger.dev dev environment: `OVERPASS_URL=https://overpass-api.de/api/interpreter`, `OVERPASS_USER_AGENT="Lqit/1.0 (+https://<your-app>.vercel.app)"`, `DAILY_RUN_CAP_PER_USER=3`, `DAILY_RUN_CAP_GLOBAL=30`. Same on Vercel where the app needs them (caps).
3. `pnpm trigger:dev` running while testing.

## 1. Goal

The core of Lqit. From a profil cible, the user launches a search; a Trigger.dev task finds places on OpenStreetMap, reads their websites, extracts and scores them in batches with the free model chain, and saves leads as it goes. The user watches every step live, can cancel, and finds the history in `/recherches`. Daily caps protect the free quotas. **This branch also creates the `leads` and `lead_evidence` tables** (the task writes them and the run page shows them); the leads screens come in `06`.

## 2. Read first

`AGENTS.md`, `docs/05-ai-agent.md` (all), `docs/11-zero-cost.md` (all), `docs/01-database.md`, `docs/00-checklist.md`, `docs/04-slice.md`, `docs/03-trpc.md` §6. Designs: `prompt_material/05-lead-searches/` and the sections «Structure de l'app» (the searches table), «Nouvelle recherche» and «Recherche en cours» of `design/lqit-screens-v1.html`.

**Context7 / installed-docs checks:** Overpass QL (`around`, `nwr`, regex values, `out center tags`, `[timeout]`, `[maxsize]`) and the Overpass usage policy; Trigger.dev 4 `schemaTask`, `queue({ concurrencyLimit })`, `metadata.set/append/increment`, `runs.cancel`, `auth.createPublicToken` scoped to one run, `useRealtimeRun` options (`skipColumns`, `onComplete`), machine presets; AI SDK 7 `Output.array`/`Output.object` with arrays; Drizzle `onConflictDoNothing` with a partial unique index target; `date_trunc` with `AT TIME ZONE 'Africa/Casablanca'`.

## 3. Data model

`lead_searches`:

| Column | Type | Notes |
| --- | --- | --- |
| conventions | id, `userId` cascade, timestamps | |
| `icpId` | text FK `icps.id`, **set null** | |
| `icpSnapshot` | jsonb | name, sectors, cities, radiusKm, targetSize, signals, excludes at launch (the list still shows the name if the profile is edited or deleted) |
| `sources` | jsonb `("osm" \| "website")[]` | `osm` always |
| `targetCount` | integer, 10 \| 20 \| 30 | |
| `status` | pgEnum `lead_search_status`: `queued`, `running`, `completed`, `failed`, `canceled` | |
| `triggerRunId` | text, nullable | |
| `progress` | jsonb, typed by `searchProgressSchema` | `steps[]`: `{ key: StepKey, status: "pending" \| "running" \| "done" \| "failed" \| "skipped", startedAt?, endedAt?, params }` and `events[]`: `{ at, type: "provider_fallback", from, to }`. **Params, never French text**: the UI builds sentences from message keys |
| usage counters | integer, default 0 | `aiRequests`, `aiRequestBudget`, `inputTokens`, `outputTokens`, `overpassRequests`, `pagesFetched`, `pagesPlanned`, `placesFound`, `placesWithWebsite`, `leadsFound`, `leadsNew`, `leadsKnown` |
| `providersUsed` | jsonb `string[]` | «Groq, après Gemini» |
| `startedAt`, `endedAt` | timestamptz | |
| `errorKey` | text, nullable | e.g. `errors.searches.overpassUnavailable`, `…aiQuota`, `…noPlaces` |

`StepKey` = `prepare`, `query_osm`, `read_sites`, `extract`, `dedupe`, `score`, `save` (the design's seven steps, in order).

`overpass_cache`: `queryHash` PK, `response` jsonb, `expiresAt` indexed (7 days).

`leads` (screens in `06`):

| Column | Notes |
| --- | --- |
| conventions, `searchId` FK cascade, `icpId` FK set null | |
| `companyName`, `website` (nullable), `domain` (nullable, normalised: no `www.`, lowercase) | |
| `neighbourhood`, `city`, `address`, `phone`, `email`, `openingHours` | business contact data only. **No person's name or role** (law 09-08; the sketch's `contactName`/`contactRole` are dropped) |
| `osmType` + `osmId` (e.g. `node`, `11823456721`), `lat`, `lon` | |
| `source` pgEnum `lead_source`: `osm`, `osm_website` | «OSM» / «OSM + site» |
| `score` integer 0–100 (CHECK), `scoreReason` text (French, one sentence) | |
| `criteria` jsonb, typed by `leadCriteriaSchema` | `{ key, value, verdict: "match" \| "partial" \| "no_match" \| "unknown" }[]`: the per-criterion lines of the lead page («Secteur», «Zone», «Vente à emporter», «Site web», «Taille») |
| `status` pgEnum `lead_status`: `new`, `qualified`, `contacted`, `won`, `lost`, `discarded`, default `new` | |

Unique partial indexes `(user_id, domain) where domain is not null` and `(user_id, osm_type, osm_id)`. Indexes `(user_id, score)`, `(user_id, status)`, `(user_id, created_at)`, `(search_id)`.

`lead_evidence`: `leadId` cascade, `userId`, `url`, `excerpt` (≤ 300 chars), `highlight` (the substring of `excerpt` to mark, nullable), `fetchedAt`.

Seed: the design's four searches (one running is not seedable: seed it `completed`; one `failed` with `overpassUnavailable`), ~40 leads across every status and score band, with evidence, long names included.

## 4. The pipeline (`src/modules/agent/server/` + `src/trigger/run-lead-search.ts`)

| Step | What | Free-tier rule |
| --- | --- | --- |
| `prepare` | ICP snapshot → Overpass QL with `lib/build-overpass-query.ts` (pure, unit-tested): `nwr` per sector tag and signal filter, `(around:<radius m>,<lat>,<lon>)` per city, `[out:json][timeout:60]`, `out center tags <limit>;` (limit = `targetCount × 8`) | — |
| `query_osm` | Cache lookup by hash, else `src/lib/overpass.ts` on the `overpass` queue (concurrency 1), UA from env, 3 attempts, ≥ 30 s back-off on 429/504. Params: `placesFound`, `placesWithWebsite`, `cached` | Overpass etiquette (`docs/05-ai-agent.md` §4) |
| `read_sites` | Candidates: places with a website first, then the rest (kept only if `has_website` isn't a signal), up to `targetCount × 1.25`. Fetch home + 1–2 picked pages (`pick-pages` from `03`), robots respected, 15 s timeout each, never twice in a run. `metadata` live: pages read / planned, current URL | polite, one domain at a time |
| `extract` | Batches of 10 companies → `extract` role → `leadExtractionSchema[]`: business contacts found on the pages, neighbourhood, size estimate, evidence quotes with their URL | ≤ 10 per call |
| `dedupe` | Against the user's existing leads by domain and OSM id (one query with `inArray`), and within the run. Params: `existing` count, `known` | — |
| `score` | Batches of 10 → `score` role → per company `score`, `scoreReason` (French), `criteria[]`, applying target size and `excludes`. **Save each scored batch immediately** (multi-row insert + `onConflictDoNothing`), then evidence rows; push `{ name, neighbourhood, score }` to `metadata.found` | ≤ 10 per call |
| `save` | Final counters, `status = completed`, `endedAt` | — |

- **AI budget** = `aiRequestBudget = targetCount / 2` (10 → 5, 20 → 10, 30 → 15). The run never exceeds it: if extraction used more than planned, scoring keeps the best candidates only.
- **Fallback events:** when `generateStructured` reports `fellBack`, append `{ type: "provider_fallback", from, to, at }` to `progress.events` and metadata. Never an error for the user.
- **Failures:** Overpass down after 3 attempts ⇒ `failed`, `errorKey = overpassUnavailable`, no lead. Chain exhausted mid-run ⇒ `failed`, `aiQuota`, leads already saved kept. Zero places ⇒ `completed` with 0 leads and the `noPlaces` hint (not a failure: it counts toward the cap).
- Every DB read/write in the task is scoped by `userId` **and** `searchId` from the payload. Smallest machine preset, `maxDuration` 900.
- Each step writes `lead_searches.progress` (stored) and `metadata` (live). Usage counters are incremented in the same update.

## 5. Procedures (`lead-searches/server/procedures.ts`), all `protectedProcedure`

- `getMany({ page })` → 10 per page, newest first; `{ items, total, totalPages }`, each with `icpSnapshot.name`, status, `startedAt`, `leadsFound`, `aiRequests`/`aiRequestBudget`.
- `getOne({ id })` → the row with progress and counters.
- `getFoundLeads({ id })` → that search's leads (name, neighbourhood, score, `status === "new"`), best score first.
- `getLaunchContext()` → ICP options with their lead counts, today's usage `{ used, cap }`, whether the global cap is reached. Prefetched by the launch page.
- `create({ icpId, targetCount, sources })` → the order matters (Neon HTTP has no transactions): validate the ICP belongs to the user → **insert the search `queued`** → count today's searches (day boundary `Africa/Casablanca`, `status <> 'failed'`) for the user and globally **including the new row** → over a cap ⇒ delete the row and throw `FORBIDDEN` with `errors.searches.userCapReached` / `globalCapReached` → `tasks.trigger` → store `triggerRunId` → return `{ searchId, runId, publicAccessToken }`. The demo rule is added in `07`.
- `cancel({ id })` → only if `queued`/`running`; `runs.cancel(triggerRunId)`, then `status = canceled`, `endedAt`. Saved leads stay.
- `getLiveToken({ id })` → a fresh token scoped to that run if still active, else `null`.

**Failed searches don't count toward the cap** (approved). Canceled ones do: they consumed quota.

`dashboard.getSummary` gains `counts.searches`, `usageToday: { used, cap }`. The sidebar's footer card and the «Recherches» count go live. `docs/03-trpc.md` §6.2's `leadSearches.getUsageToday` is replaced by this field (doc updated).

## 6. Screens and routes

| Route | Spec |
| --- | --- |
| `/recherches` | `searches-list.png` (the content area). Replaces the `01` placeholder. `PageHeader` «Recherches», «Chaque recherche part d'un profil cible et tourne en arrière-plan.», action «+ Nouvelle recherche». Table: Profil cible, Statut (run badge; running has a spinner icon), Lancée («Aujourd'hui, 17:42», «21 nov., 10:05»), Leads trouvés («—» while running), Requêtes IA («4 / 10», tabular), chevron. Row → `/recherches/<id>`. Empty: `EmptyState` «Aucune recherche pour l'instant» / «Choisissez un profil cible et lancez votre première recherche.» + «Nouvelle recherche» (not drawn; shared pattern). A running row refreshes through `refetchInterval: 5000` while any row is `queued`/`running` (no realtime on the list) |
| `/recherches/nouvelle?icp=<id>` | `new-search.png`. Left: «Profil cible» radio cards (name, sectors + zone line, «54 leads» right; the `icp` param preselects, else the most recent); «Sources» three checkbox cards: OpenStreetMap (checked, disabled, «Toujours utilisée pour trouver les lieux.»), Sites web (checked, «Lus pour extraire et noter.»), Google Maps (disabled, `later` badge «Plus tard», «Payant, non branché.»); «Nombre de leads visé» toggle group 10/20/30 (default 20) + hint «Plus de leads demande plus de requêtes IA. 20 tient en 10 requêtes.» Right, sticky: «Récapitulatif» card (Profil, Sources, Objectif, Durée; three `Stat`s: «1 requête OSM», «≤ 10 requêtes IA», «~25 pages lues»; «Coût · 0 MAD, offres gratuites»; «Recherches aujourd'hui 1 sur 3» + bar), cobalt «🔍 Lancer la recherche», note «Vous suivrez la recherche en direct.» The recap follows every choice (`useWatch`); estimates from `lib/estimate-search.ts` (pure): duration 10 → «2 à 4 min», 20 → «3 à 6 min», 30 → «5 à 9 min»; pages ≈ target × 1.25. On launch: toast «Recherche lancée» + «Suivre», navigate to `/recherches/<id>` with the token passed through a short-lived client store (no token in the URL). Cap states: `new-search-user-cap.png` (bar full, warning alert «Limite du jour atteinte. Vous pourrez relancer demain à partir de 00:00, heure du Maroc.», button disabled) and `new-search-global-cap.png` («Lqit a atteint sa limite partagée pour aujourd'hui. Elle protège les quotas gratuits de tous. Réessayez demain.»). No ICP at all ⇒ `EmptyState` linking to `/icp` (derived) |
| `/recherches/[searchId]` | `run-running.png`. Title = profile name + run badge; «Lancée aujourd'hui à 17:42, objectif 20 leads.»; action «⊘ Annuler la recherche» (destructive-outline) while active. Left card «Étapes · 3 étapes sur 7»: vertical stepper, done = cobalt check, running = spinner ring, pending = number; each with a detail line built from params («148 lieux trouvés, dont 41 avec un site web. Résultat gardé 7 jours en cache.», «14 pages lues sur 24. En cours : mokastation.ma/menu» + progress bar) and its duration right-aligned; a fallback event renders as an amber alert inside its step («17:45 : limite de Gemini atteinte. Bascule automatique vers Groq, aucune action de votre part.»). Right: «Consommation · quotas gratuits» (`Stat`s: «4 sur 10 requêtes IA», «21 380 jetons», «14 pages lues», «1 requête OSM»; rows «Modèle · Groq, après Gemini», «Coût · 0 MAD»), then «Trouvés jusqu'ici · 3 notés»: rows with the found marker, name, neighbourhood, `ScoreBadge`; the company being read shows «en lecture». Footer: `OsmAttribution` |
| Live mechanics | `run-progress.tsx` is the only component on this page using `useRealtimeRun` (`skipColumns: ["payload","output"]`). It renders from realtime metadata while the run is active and from `getOne` + `getFoundLeads` otherwise. `onComplete` ⇒ invalidate `leadSearches.getOne`, `getFoundLeads`, `getMany`, `dashboard.getSummary`. A reopened page with an active run asks `getLiveToken`; a finished one never subscribes |
| Completed | `run-completed.png`: badge «Terminée»; summary card with `Stat`s «18 leads trouvés», «12 nouveaux», «6 déjà connus», rows Durée «4 min 38», Requêtes IA «9 sur 10», Pages lues «24»; actions «Voir les 12 nouveaux leads» (cobalt → `/leads?recherche=<id>&statut=new`, works fully once `06` lands) and «Relancer» (outline → `/recherches/nouvelle?icp=<icpId>`). Steps collapse to their final state |
| Failed | `run-failed.png`: badge «Échouée»; failed step in red with the reason («Le serveur Overpass n'a pas répondu après 3 essais.»); note «Aucun lead enregistré. Cette recherche ne compte pas dans votre limite du jour.»; actions «Relancer», «Modifier le profil» (→ `/icp/<icpId>`, hidden if the profile was deleted) |
| Cancel | `run-cancel-confirm.png` through `useConfirm`: «Annuler cette recherche ?» / «Les 3 leads déjà notés seront enregistrés. Les étapes restantes ne seront pas lancées.» / «Continuer la recherche» / «Annuler la recherche» (destructive). Canceled = badge «Annulée», steps not run shown as «skipped» (muted) |
| Mobile | `run-mobile.png`: title + badge, the stepper compact, a 3-stat row («4 req. IA», «14 pages», «3 notés»), «Annuler la recherche» full width at the bottom |

Also in this branch: the «Lancer» column and the «Lancer une recherche» header action in `04`'s ICP screens; the ICP list's «Dernière» column (last search date, «, échouée» when failed) from `lead_searches`. Breadcrumbs «Recherches › Nouvelle recherche» and «Recherches › <name>».

## 7. Must NOT

No Google Places or Browserbase code (only the `LeadSource` interface with an `OsmSource`), no model or Overpass call outside the task, no realtime hook outside `run-progress.tsx` and `03`'s `draft-progress.tsx`, no broader Trigger.dev token than one run's read token, no French sentences stored in `progress`, no leads UI beyond the run page (that's `06`), no personal names stored.

## 8. Acceptance

**Agent checks**
1. Done checklist clean.
2. Unit: `buildOverpassQuery` (fixtures per sector/signal/city), `estimateSearch`, domain normalisation, dedupe, candidate selection, progress → message params, the cap-day boundary (23:59 vs 00:01 Casablanca), fallback event recording. Overpass and models never hit in tests (recorded fixtures, `ai/test` mock).
3. A task-level test with mocked Overpass + models: a 20-lead run makes ≤ 10 model calls, saves leads per batch, skips duplicates.
4. E2E (DB secret): launch page renders with the recap; user cap state when 3 searches exist today; a failed search doesn't block the 3rd. Live runs are not run in CI.
5. Invalidations listed (`create`, `cancel`, `onComplete`).

**Only the human can check**
1. A real search on «Cafés à emporter, Casablanca» with `pnpm trigger:dev`: steps advance live, leads appear while scoring, usage ≤ 10 AI requests, total under ~6 min. Screens match the PNGs.
2. Force a 429 (e.g. a bad Gemini key) and see the fallback alert, the run still completing on Groq.
3. Cancel mid-run: leads already scored stay; the run is canceled in the Trigger.dev dashboard.
4. Overpass etiquette: one request at a time, cache hit on an identical second search (`query_osm` says so).
5. Trigger.dev usage after a few runs stays well inside the $5 monthly free credit.

## 9. Hand-off to Abdelhadi (he does all version control)

Never run a git or gh write command (the hook blocks them; AGENTS.md §4 rule 10). When the done checklist passes, **stop and tell Abdelhadi the branch is ready to commit**, with:

1. `git status --short` and `git diff --stat` output.
2. The changed files grouped into the commits below, each with its suggested message (migrations always in the same commit as `schema.ts`).
3. The done checklist as Markdown, ready to paste into his PR description.

Abdelhadi stages, commits, pushes, opens the PR and merges himself.

Suggested commit messages: `feat(db): lead_searches, overpass_cache, leads, lead_evidence` → `feat(agent): overpass query builder and client` → `feat(agent): extraction and scoring batches` → `feat(trigger): run-lead-search` → `feat(lead-searches): procedures and caps` → `feat(lead-searches): list and launch screens` → `feat(lead-searches): live run page` → `feat(icps): launch actions and last search`.