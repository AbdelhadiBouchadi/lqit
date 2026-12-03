# 06-leads — lead table, lead page with evidence, pipeline, CSV export

**Branch:** `06-leads` · **Depends on:** `05-lead-searches` (tables `leads`, `lead_evidence` exist) · **Next:** `07-demo-and-limits`

## 0. Before the agent starts (the human does this)

`05` merged, CI green, `git switch -c 06-leads`. The seed has ~40 leads (from `05`); run `pnpm db:seed` on the `dev` branch.

## 1. Goal

Everything the user does with what Lqit found: a dense, filterable, sortable table whose state lives in the URL; a lead page that shows **why** the score is what it is (criteria and quoted evidence); the status pipeline with history; bulk actions; CSV export with the OSM attribution. No AI and no network call in this branch.

## 2. Read first

`AGENTS.md`, `docs/00-checklist.md`, `docs/04-slice.md` (§3 params, §4 views, §5 mutations), `docs/03-trpc.md` §6, `docs/06-ui.md`, `docs/08-i18n.md` §4. Designs: `prompt_material/06-leads/` and the sections «Leads» and «Fiche lead et preuves» of `design/lqit-screens-v1.html`.

**Context7 checks:** nuqs 2 `createLoader` with `urlKeys`, `parseAsStringLiteral`, `parseAsArrayOf`, `clearOnDefault`; TanStack Table v8 row selection with server pagination; Drizzle dynamic `where` with `and(...)`, `ilike`, `count()` over the same filter; Base UI `Select` inline in a table cell without triggering the row click; RFC 4180 CSV escaping; `Blob` download in the browser.

## 3. Data model

Add `lead_events` (the «Historique» card): `id`, `userId` cascade, `leadId` cascade, `type` pgEnum `lead_event_type`: `found`, `status_changed`, `fromStatus` / `toStatus` (`lead_status`, nullable), `searchId` (set null), `createdAt`. Index `(lead_id, created_at)`.

- The task from `05` inserts a `found` event per new lead (multi-row insert with the batch). Backfill seeded leads in the seed.
- Every status change inserts a `status_changed` event **after** the update succeeds (no transactions on Neon HTTP: update first, event second; a missing event is acceptable, a wrong status is not).

## 4. URL state (`leads/params.ts` + `hooks/use-leads-filters.ts`)

Code keys stay English; **the URL shows French keys** through nuqs `urlKeys` (declared change: the approved design shows `/leads?score=50&tri=score`, and AGENTS.md rule 6 is updated to «enum values stay English; URL keys may be French through `urlKeys`»):

| Code key | URL key | Parser | Default |
| --- | --- | --- | --- |
| `search` | `q` | string | `""` |
| `minScore` | `score` | literal 0 \| 50 \| 75 \| 90 | 0 |
| `statuses` | `statut` | array of `LeadStatus` | `[]` |
| `icpId` | `icp` | string | null |
| `source` | `source` | `osm` \| `osm_website` | null |
| `searchId` | `recherche` | string | null |
| `sort` | `tri` | `score` \| `recent` \| `name` | `score` |
| `page` | `page` | integer | 1 |

Page size **10** (`LEADS_PAGE_SIZE` in the slice's constants; the design says 10 rows per page). Any filter change resets `page`.

## 5. Procedures (`leads/server/procedures.ts`), all `protectedProcedure`, every `where` scoped

- `getMany(filters)` → `{ items, total, totalPages, newCount }`; items carry `icpName` (join), `searchId`. Search matches `company_name` or `domain` (`ilike`, `pg_trgm` index from `00` if useful). Sort `score` = score desc then newest.
- `getOne({ id })` → lead + evidence + events + search (name, date) + ICP name.
- `getNeighbors({ id, ...filters })` → `{ position, total, prevId, nextId }` in the filtered, sorted list (window function, one query).
- `updateStatus({ id, status })`, `updateStatusMany({ ids, status })` (≤ 100 ids).
- `remove({ id })`, `removeMany({ ids })`. Evidence and events cascade. The design's confirm says a later search can find the company again: deletion removes the row, so the unique index doesn't block it.
- `export(filters | { ids })` → `{ filename, csv }`: UTF-8 with BOM (Excel), `;` separator (French Excel), header row in French, columns: Entreprise, Site, Quartier, Ville, Adresse, Téléphone, E-mail, Horaires, Score, Raison, Statut, Profil cible, Source, Lien OpenStreetMap, Trouvé le. **Last line: «Lieux : © les contributeurs d'OpenStreetMap, licence ODbL, https://www.openstreetmap.org/copyright»**. Max 1,000 rows. Pure `toCsv` in `leads/lib/`, unit-tested. The client downloads it with a `Blob`; no route handler.
- `getFilterOptions()` → ICP options and the user's searches (`{ id, label }`) for the filter selects.

`dashboard.getSummary` gains `counts.leads`. The ICP list (`04`) gets its «Leads» column and the edit page its «54 leads trouvés par ce profil, en 2 recherches.» line. The run page's «Voir les N nouveaux leads» now lands on a filtered table.

## 6. Screens and routes

| Route | Spec |
| --- | --- |
| `/leads` | `leads-list.png`. `PageHeader` «Leads», «86 leads, dont 23 nouveaux.», action «⤓ Exporter en CSV» (exports the filtered set). `LeadsListHeader` (inside `HydrationBoundary`, outside `Suspense`): search input «Entreprise ou domaine…» (debounced 300 ms), filter chips/selects «Score ≥ 50», «Statut», «Profil cible», «Source», «Recherche», «Réinitialiser» (only when a filter is set). Table: checkbox, Entreprise (name 600 + domain muted; citron `FoundMarker` before the name when `status = new`), Quartier, Profil cible, Score (`ScoreBadge`), Statut (**inline `StatusSelect`**, a click doesn't open the row), Source («OSM + site» / «OSM»), Trouvé (`RelativeTime`), row «⋯» menu (Ouvrir, Supprimer). Row click → `/leads/<id>?<same filters>`. Footer: «1 à 10 sur 37 leads» + pagination; `OsmAttribution` under the table. Selection ⇒ `SelectionBar` «2 sélectionnés» with «Changer le statut» (menu of statuses), «Exporter», «Supprimer» (confirm with the count) |
| States | `leads-empty.png` (no lead at all: «Aucun lead pour l'instant» / «Lancez une première recherche à partir d'un profil cible. Les leads apparaîtront ici, notés sur 100.» + «Nouvelle recherche»), `leads-no-results.png` («Aucun lead ne correspond à ces filtres», a description naming the active filters, «Réinitialiser les filtres»), `leads-loading.png` (skeleton rows), `leads-error.png` («Impossible de charger les leads» / «La base de données n'a pas répondu. Vos leads sont intacts : réessayez dans un instant.» + «Réessayer») |
| Mobile | `leads-mobile.png`: search input + «Filtres» button with the active-filter count; «37 leads, triés par score»; **cards instead of the table** (name, domain + neighbourhood, score badge right, status badge + relative time). `leads-mobile-filters.png`: filters in a Base UI Drawer (`ResponsiveDialog`): «Score minimum» segmented (Tous / 50 / 75 / 90), «Statut» chips (multi), «Profil cible» select, «Réinitialiser» + cobalt «Voir 37 leads» (count from a light `count` query with the draft filters). Filters apply on «Voir», not live |
| `/leads/[leadId]` | `lead-detail.png`. Header bar right: «2 sur 37» + ‹ › (from `getNeighbors`, keeping the URL filters; disabled at the ends; `J`/`K` keyboard shortcuts optional). Title = company + status badge; under it the domain (globe, external link) and «Maârif, Casablanca» (pin). Actions: «Statut : Nouveau ⌄» select and a «⋯» menu (Supprimer). Score card: big score in Martian Mono cobalt + «sur 100» + band label («Correspondance forte» ≥ 75, «Correspondance moyenne» 50–74, «Correspondance faible» < 50); the reason sentence; the criteria list (check = match, `?` amber = partial/unknown, × = no match; label + value). «Preuves · 3 pages lues par l'IA pour ce score»: one card per evidence (file icon, URL link with external icon, date right, the quote in «…» with `highlight` marked by a citron **background** — the one place citron sits behind text, as the brand's text-selection colour; text stays ink). Right column: «Coordonnées publiques» (website, phone `tel:`, e-mail `mailto:`, address, hours; footer «Coordonnées d'entreprise uniquement, aucune donnée personnelle.»), «Origine» (Lieu → `https://www.openstreetmap.org/<type>/<id>`, Recherche → `/recherches/<id>`, Profil, `OsmAttribution`), «Historique» (events newest first: «Trouvé par la recherche», «Statut changé : Qualifié», each with its time) |
| Lead mobile | `lead-detail-mobile.png`: single column: header with back, name, domain + neighbourhood, score + status, reason, criteria labels, evidence cards; contacts/origin/history below |
| Delete | `useConfirm` («Supprimer Café Bloom ?» / «Le lead et ses 3 preuves seront supprimés. Si une prochaine recherche retrouve cette entreprise, elle reviendra comme nouveau lead.» / «Garder» / «Supprimer»), then back to `/leads` with the filters, toast |
| Status change | Toast «Statut changé : Qualifié» / company name / «Annuler» (calls `updateStatus` back to the previous value). No optimistic update (`docs/04-slice.md` §5) |
| Not found | A lead of another user or a deleted one ⇒ the ErrorBoundary not-found state with a link back to `/leads` |

`StatusSelect` (`leads/ui/status-select.tsx`) is the one status control, used in the row, the lead header and the bulk bar. Status labels: Nouveau, Qualifié, Contacté, Gagné, Perdu, Écarté.

## 7. Must NOT

No AI call, no website fetch, no route handler for CSV, no `setQueryData`, no person's data shown or exported, no filter state in `useState` (except the mobile drawer's draft before «Voir»).

## 8. Acceptance

**Agent checks**
1. Done checklist clean.
2. Unit: `toCsv` (quotes, `;`, newlines, BOM, attribution line), score band, filter → SQL builder, `getNeighbors` edge positions.
3. E2E (DB secret): `/leads?score=50&tri=score` first paint makes zero `/api/trpc` calls; filters update the URL and survive reload; inline status change shows the toast and «Annuler» restores; bulk delete with confirm; next/previous on the lead page stays within the filtered list; a second user gets not-found on the first user's lead; mobile cards at 390px.
4. Invalidations listed for every mutation (`leads.getMany`, `getOne`, `getNeighbors`, `dashboard.getSummary`, `icps.getMany`, `leadSearches.getFoundLeads`).

**Only the human can check**
1. Screens match the 10 PNGs, including the mobile drawer.
2. The CSV opens correctly in Excel (French locale) and LibreOffice, accents intact, attribution present.
3. Long names and missing contacts render cleanly (seed has them).
4. Every visible string reads natively in French.

## 9. Hand-off to Abdelhadi (he does all version control)

Never run a git or gh write command (the hook blocks them; AGENTS.md §4 rule 10). When the done checklist passes, **stop and tell Abdelhadi the branch is ready to commit**, with:

1. `git status --short` and `git diff --stat` output.
2. The changed files grouped into the commits below, each with its suggested message (migrations always in the same commit as `schema.ts`).
3. The done checklist as Markdown, ready to paste into his PR description.

Abdelhadi stages, commits, pushes, opens the PR and merges himself.

Suggested commit messages: `feat(db): lead_events` → `feat(leads): procedures, params and csv` → `feat(leads): table, filters and bulk actions` → `feat(leads): lead page with evidence and history` → `feat(leads): mobile cards and filter drawer` → `feat(icps): lead counts`.