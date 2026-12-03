# 04-icps — target profiles (ICP): list, form, AI suggestions

**Branch:** `feat/04-icps` (fixes: `fix/04-icps`) · **Prompt file:** `04-icps.md` · **Depends on:** `03-business-profile` · **Next:** `05-lead-searches`

## 0. Before the agent starts (the human does this)

`03` merged, CI green, `git switch -c feat/04-icps`. `pnpm trigger:dev` running while testing suggestions.

## 1. Goal

The user manages **profils cibles** (ICPs): who they're looking for, expressed in terms OpenStreetMap can actually answer (sector → OSM tag, city + radius, signals → OSM tags), plus what only the AI can judge (target size, exclusions). The AI suggests profiles from the business profile. Onboarding step 3 («Premier profil cible») is finished here.

In the UI the word is **«profil cible»**; «ICP» appears only in the route `/icp` and once as an explanation («profil client idéal»), per `docs/08-i18n.md` §6.

## 2. Read first

`AGENTS.md`, `docs/00-checklist.md`, `docs/04-slice.md`, `docs/05-ai-agent.md` §1–4, `docs/11-zero-cost.md`, `docs/06-ui.md`. Designs: `prompt_material/04-icps/` and «Profils cibles (ICP)» in `design/lqit-screens-v1.html`.

**Context7 checks:** OSM wiki for every tag in the allow-list (exact keys and values: `amenity=cafe`, `amenity=fast_food`, `shop=bakery`, `shop=pastry`, `amenity=ice_cream`, `tourism=hotel` + `stars`, `takeaway`, `outdoor_seating`, `opening_hours`, `website`, `contact:website`), Base UI combobox (multiple, chips), react-hook-form `useFieldArray` if used, Trigger.dev `schemaTask`.

**Built in `01-design-system`, use as is** (`docs/06-ui.md` §9): confirmations through `useConfirm` (`if (await confirm()) …`) and every modal through `ResponsiveDialog`; lists through the shared `DataTable` (TanStack Table **v9**, row selection only: sorting, filtering and paging stay server-side in the URL); `PageHeader`, `EmptyState`/`ErrorState`/`LoadingState`, `ScoreBadge`, `FoundMarker`, `Stat`, `RelativeTime`, `OsmAttribution`, `CommandSelect`. Don't rebuild any of them.

**Shell and routes for this branch:** pass `counts.icps` to the «Profils cibles» nav item. Add `@breadcrumb/icp/page.tsx`, `@breadcrumb/icp/nouveau/page.tsx` and `@breadcrumb/icp/[icpId]/page.tsx` (the last one with the client name crumb), and **remove `/icp` from `UNBUILT_ROUTES`**.

## 3. Data model

`icps`:

| Column       | Type                                                                   | Notes                                                                              |
| ------------ | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| conventions  | `id`, `userId` (cascade), timestamps                                   |                                                                                    |
| `name`       | text, 1–80                                                             | «Nom du profil»                                                                    |
| `sectors`    | jsonb `SectorKey[]`, 1–5                                               | keys from `ICP_SECTORS` (allow-list, below)                                        |
| `cities`     | jsonb `CityKey[]`, 1–3                                                 | from `MOROCCO_CITIES` (`03`). Default = business profile's `serviceArea` (first 3) |
| `radiusKm`   | integer, one of 5, 10, 15, 20, 30                                      | «Rayon»                                                                            |
| `targetSize` | pgEnum `icp_target_size`: `any`, `independent`, `small_chain`, `large` | «Taille visée». OSM has no size: the AI estimates it from the site at scoring time |
| `signals`    | jsonb `SignalKey[]`                                                    | from `ICP_SIGNALS`; `has_website` checked by default                               |
| `excludes`   | text, nullable, ≤ 300                                                  | «À exclure», applied by the AI when scoring                                        |
| `status`     | pgEnum `icp_status`: `suggested`, `active`                             | suggestions are rows with `suggested`                                              |
| `origin`     | pgEnum `icp_origin`: `manual`, `ai`                                    |                                                                                    |
| `rationale`  | text, nullable                                                         | the one-line reason on a suggestion card                                           |

On `business_profiles` add `icpSuggestStatus` pgEnum (`idle`, `running`, `failed`) + `icpSuggestRunId`.

Index `(user_id, status, updated_at)`. Seed the design's three profiles (Cafés à emporter Casablanca 15 km; Boulangeries-pâtisseries Rabat + Salé 10 km; Hôtels 3-4 étoiles Marrakech 20 km) and the two suggestions (Snacks et sandwicheries Mohammedia 8 km; Glaciers Casablanca 15 km).

**Declared change from the design:** the edit screen shows one «Ville» select, but the list shows «Rabat et Salé». `cities` is therefore a multi-select of 1 to 3 cities rendered in the «Ville» slot. Radius is chosen from fixed steps (the design's dropdown). Tell the human in the PR.

## 4. Allow-lists (`src/modules/icps/constants.ts`)

- `ICP_SECTORS`: `{ key, labelKey, tags: { key: string; value: string }[] }[]`, at least: café, restauration rapide, restaurant, boulangerie, pâtisserie, glacier, hôtel, riad / maison d'hôtes, supermarché / épicerie, pharmacie, salon de coiffure, salle de sport, garage, cabinet médical / dentiste, école privée, agence immobilière, bureau (`office=company`). The tag shown next to each sector in the picker is rendered from `tags` (mono, muted).
- `ICP_SIGNALS`: `{ key, labelKey, tag, appliesTo?: SectorKey[] }[]`: vente à emporter (`takeaway=yes`), a un site web (`website` or `contact:website`), horaires renseignés (`opening_hours`), terrasse (`outdoor_seating=yes`), 3 ou 4 étoiles (`stars~3|4`, hotels only), livraison (`delivery=yes`). A signal that doesn't apply to the selected sectors is hidden.
- These lists are **the** allow-list: the AI may only return keys from them (Zod `z.enum` built from the constants).
- `lib/describe-icp-query.ts` (pure, unit-tested): ICP → the structured lines of the «Ce que Lqit va chercher» panel (tags joined with «ou», signals with «avec», radius and cities). `05` builds the real Overpass query next to it from the same inputs.

## 5. AI suggestions

- Task `src/trigger/suggest-icps.ts` (queue `ai`): reads the business profile (scoped), one `draft`-role call (Flash, falls back) → `icpSuggestionsSchema`: up to 3 `{ name, sectors, cities, radiusKm, targetSize, signals, excludes, rationale }`, keys from the allow-lists only; deletes the user's previous `suggested` rows, inserts the new ones, sets `icpSuggestStatus`.
- No realtime for this one (keep realtime connections for the two progress screens): the UI polls `icps.getSuggestions` with `refetchInterval: 2000` **only while** status is `running`.
- Profile without `confirmedAt` ⇒ `suggest` refuses with `errors.icps.profileMissing`, and the UI links to `/bienvenue`.

## 6. Procedures (`icps/server/procedures.ts`), all `protectedProcedure`, all scoped

`getMany()` (active only, newest first; `{ items, total }`; derived columns `leadCount` and `lastSearch` arrive in `05`/`06`), `getOne({ id })`, `create`, `update`, `remove` (deletes; FKs from later tables are `set null`), `getSuggestions()` → `{ status, items }`, `suggest()` → triggers the task, `acceptSuggestion({ id })` → `status = active`, `dismissSuggestion({ id })` → delete, `getOptions()` → `{ id, name }[]` for selects in `05`/`06`.

`dashboard.getSummary` gains `counts.icps`; the sidebar shows it on «Profils cibles».

## 7. Screens and routes

| Route                    | Spec                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/icp`                   | `icp-list.png`. `PageHeader` «Profils cibles», description «Qui vous cherchez : secteur, zone et signaux. Chaque recherche part d'un profil.», actions «✦ Suggérer avec l'IA» (outline) and «+ Nouveau profil» (cobalt). Table: Profil (bold), Secteurs (chips), Zone («Casablanca, 15 km»), Signaux (chips), Leads, Dernière, and a right-aligned «Lancer ›» outline button. **The design clips the «Lancer» column at 1296px: make the table fit (truncate Secteurs/Signaux chips with «+2») so it's fully visible.** Leads, Dernière and «Lancer» are added in `05` (Lancer → `/recherches/nouvelle?icp=<id>`) and `06` (lead count); until then those columns are not rendered. Row click → `/icp/<id>`. Under the table: section «✦ Suggestions de l'IA · d'après votre profil d'entreprise», dashed cards in a 2-column grid: name, «Ignorer» (ghost), «+ Ajouter» (outline), rationale, chips (sector, zone). While running: two dashed skeleton cards. Empty list (no active profile): `EmptyState` «Aucun profil cible pour l'instant» / «Lqit peut en proposer à partir de votre profil d'entreprise.», primary action «✦ Suggérer avec l'IA», secondary «Créer à la main» |
| `/icp/nouveau`           | **Derived**: same layout as the edit screen, title «Nouveau profil», no «Supprimer», no lead count line. A full page rather than a dialog because the form is long and has a side panel (declared deviation from `docs/00-checklist.md` step 16)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `/icp/[icpId]`           | `icp-edit.png`. Title = profile name, description «54 leads trouvés par ce profil, en 2 recherches.» (from `05`/`06`; hidden before), action «Lancer une recherche ›» (from `05`). Form card left: Nom du profil; Secteurs (multi combobox, chips «Café amenity=cafe ×», placeholder «Rechercher un secteur…», hint «Chaque secteur correspond à un tag OpenStreetMap.»); Ville + Rayon; Taille visée (select, hint «OpenStreetMap ne donne pas la taille : l'IA l'estime en lisant le site.»); Signaux recherchés (2-column checkbox cards: label + mono tag under it); À exclure (input, hint «Appliqué par l'IA au moment de la notation.»); footer «🗑 Supprimer» (destructive-outline, left), «Annuler» + «Enregistrer» (right). Right panel «Ce que Lqit va chercher»: checklist lines from `describeIcpQuery` that update **live as the form changes** (`useWatch`), amber alert «OpenStreetMap recense moins de commerces au Maroc que Google Maps. Si les résultats sont rares, élargissez le rayon ou retirez un signal.», cobalt-tint note «Ensuite, l'IA lit chaque site, applique la taille et les exclusions, puis note le lead sur 100.»                              |
| Delete                   | `useConfirm`: «Supprimer ce profil ?» / «Les leads déjà trouvés sont gardés. Les recherches lancées avec ce profil restent visibles.» → «Garder» / «Supprimer». Then `/icp` + toast                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `/bienvenue?etape=cible` | **Derived** step 3 in the onboarding shell: title «Votre premier profil cible», description «Voici ce que l'IA propose d'après votre profil. Ajoutez-en un, puis modifiez-le si besoin.» Triggers `suggest` on arrival if there is no suggestion yet; shows the suggestion cards; «Ajouter» accepts and opens `/icp/<id>`; link «Créer à la main» → `/icp/nouveau`; «Passer cette étape» → `/recherches`. Set the `TODO(04)` from `03` to point here                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

Breadcrumbs: «Profils cibles» › name. Toasts: «Profil enregistré», «Profil ajouté», «Profil supprimé».

## 8. Must NOT

No Overpass call (only the plain-language description), no lead search, no free-text OSM tag (allow-list only), no realtime hook, no hard-coded French in constants (label keys only).

## 9. Acceptance

**Agent checks**

1. Done checklist clean (typecheck, lint, test, build, e2e).
2. Unit: `describeIcpQuery`, signal filtering by sector, schemas (1–5 sectors, 1–3 cities), suggestion schema rejects a key outside the allow-list.
3. E2E: create a profile by hand, edit it, the panel updates live, delete with confirm; second user can't open the first user's `/icp/<id>` (not-found state).
4. Invalidations listed (`icps.getMany`, `getOne`, `getSuggestions`, `getOptions`, `dashboard.getSummary`).

**Only the human can check**

1. Screens match `icp-list.png` and `icp-edit.png`; the derived screens (`/icp/nouveau`, onboarding step 3, empty state) are acceptable.
2. «Suggérer avec l'IA» on a real profile gives sensible Moroccan suggestions in 5–15 s, with one model call.
3. The «Lancer» column is no longer clipped.

## 10. Hand-off to Abdelhadi (he does all version control)

Never run a git or gh write command (the hook blocks them; AGENTS.md §4 rule 10). When the done checklist passes, **stop and tell Abdelhadi the branch is ready to commit**, with:

1. `git status --short` and `git diff --stat` output.
2. The changed files grouped into the commits below, each with its suggested message (migrations always in the same commit as `schema.ts`).
3. The done checklist as Markdown, ready to paste into his PR description.

Abdelhadi stages, commits, pushes, opens the PR and merges himself.

Suggested commit messages: `feat(db): icps` → `feat(icps): allow-lists and query description` → `feat(icps): procedures` → `feat(trigger): suggest-icps` → `feat(icps): list, form and suggestions` → `feat(onboarding): step 3`.
