# 01-design-system — tokens, fonts, shared composites, app shell

**Branch:** `feat/01-design-system` (fixes: `fix/01-design-system`) · **Prompt file:** `01-design-system.md` · **Depends on:** `00-foundation` · **Next:** `02-auth`

## 0. Before the agent starts (the human does this)

1. `00-foundation` is merged into `main` and CI is green.
2. `git switch main && git pull && git switch -c feat/01-design-system`.
3. `frontend-design` and `impeccable` are installed (see `00-foundation` §7). The agent loads both for this branch.

## 1. Goal

Turn the approved brand and screens into code: the Lqit theme on shadcn (Base UI, `base-nova`), the three fonts, every shadcn component the v1 screens use, the shared composites in `src/components/shared/`, and the **app shell** (sidebar, header, breadcrumb) exactly as designed. No feature, no auth, no table. At the end, every later branch composes screens from parts that already look like Lqit.

## 2. Read first

`AGENTS.md`, `docs/06-ui.md` (all of it), `docs/08-i18n.md`, `docs/03-trpc.md` §6, `docs/07-testing.md`, then:

- **The approved designs:** `design/lqit-screens-v1.html` (open it in a browser; every screen, with real French copy) and `design/lqit-brand-board-v2.html` (tokens, type scale, components and their states).
- **This branch's references:** `prompt_material/01-design-system/` — the PNGs and `screens.md`.
- `brand/README.md`, `brand/tokens/globals.css`, `brand/tokens/fonts.ts`.

**Context7 / installed-docs checks required before writing each part** (state in your reply which you checked): shadcn 4 CLI `add` with the Base UI registry and `base-nova` (`sidebar`, `dashboard-01` block), Base UI `Drawer`, `Dialog`, `Menu`, `Select`, `Combobox`/`Popover`, `Tooltip` (provider), Tailwind v4 `@theme inline` and `@custom-variant dark`, `next/font/google` variable fonts, TanStack Table v8 (row selection, `getRowId`), `sonner` (actions on toasts), Next.js 16 parallel routes (`@slot` + `default.tsx`), `next-intl` 4 `useFormatter` relative time.

## 3. Tokens and fonts

| Do          | Spec                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Theme       | Merge `brand/tokens/globals.css` into `src/app/globals.css` over the shadcn output. `shadcn add` can write into `brand/tokens/globals.css` (it takes the first `globals.css` it finds, as `init` did in `00`): check `git diff brand/` after every `add` and restore the file if touched. Keep every shadcn variable name (`--primary`, `--sidebar-*`, `--chart-*`…), add `--found`, `--found-foreground`, `--success`, `--warning` and their `@theme inline` mappings. Base radius `0.375rem`. Light theme leads; `.dark` defined from the board. `body { position: relative; }` (Base UI Drawer on iOS) |
| Fonts       | `brand/tokens/fonts.ts` → `src/lib/fonts.ts`. Variables on `<html>` in the root layout. `font-sans` = Hanken Grotesk, `font-display` = Alexandria, `font-mono` = Martian Mono. `tabular-nums` utility on tables                                                                                                                                                                                                                                                                                                                                                                                           |
| Density     | Controls 32px (`h-8`), table rows 44–46px, borders not shadows; shadows only on popover, menu, dialog, drawer, toast                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Citron rule | `--found` is a fill only (new-lead square, logo tile). Never text, never a button. Add a lint-free convention: the only consumers are `FoundMarker` and the logo                                                                                                                                                                                                                                                                                                                                                                                                                                          |

## 4. shadcn components

Add with the CLI (`pnpm dlx shadcn@4.23.1 add …`, check `--help` first) or the shadcn MCP. Never hand-copy, never Radix:

`sidebar`, `breadcrumb`, `separator`, `tooltip`, `dropdown-menu`, `avatar`, `badge`, `card`, `input`, `input-group`, `textarea`, `field`, `label`, `checkbox`, `select`, `combobox` (or `command` + `popover` if the Base UI registry has no combobox; say which), `toggle-group`, `table`, `pagination`, `skeleton`, `progress`, `spinner`, `alert`, `dialog`, `drawer`, `sheet`, `sonner`, `kbd`, `empty` (if it exists in the registry; otherwise `EmptyState` is ours).

Variants to add in `components/ui/` (tokens and variants only):

- `badge`: `status-new`, `status-qualified`, `status-contacted`, `status-won`, `status-lost`, `status-discarded`, `run-queued`, `run-running`, `run-completed`, `run-failed`, `run-canceled`, `ai` («Proposé par l'IA»), `later` («Plus tard»). Colours from the board.
- `button`: keep shadcn's; add `destructive-outline` (the red outlined «Annuler la recherche» / «Supprimer»).
- `alert`: `info` (cobalt tint), `warning` (amber tint, used for OSM coverage and AI fallback), `destructive`.

## 5. Shared composites (`src/components/shared/`)

The contracts are in `docs/06-ui.md` §5. Build all of them now, plus the ones below that the approved screens need in 2+ slices:

| Component                                                   | Contract                                                                                                                                                                                                                                          | Seen in                                        |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| `page-header.tsx`                                           | Title (Alexandria 28/600), optional status badge next to the title, description, actions slot right-aligned                                                                                                                                       | every screen                                   |
| `responsive-dialog.tsx`                                     | Dialog ≥768px, Base UI Drawer below                                                                                                                                                                                                               | confirmations, filters                         |
| `confirm-dialog.tsx` + `src/hooks/use-confirm.tsx`          | `const [ConfirmDialog, confirm] = useConfirm({ title, description, confirmLabel, cancelLabel, variant })`. `confirm()` → `Promise<boolean>`. Destructive variant = red confirm button                                                             | `confirm-dialog.png`, `run-cancel-confirm.png` |
| `data-table.tsx`                                            | Generic over TanStack Table. Props: `columns`, `data`, `onRowClick?`, `getRowId`, `enableRowSelection?`, `onSelectionChange?`, `stickyHeader`. Dense rows, hover tint, selected row = accent tint                                                 | lists                                          |
| `selection-bar.tsx`                                         | Floating bar at the bottom centre: «N sélectionnés» + actions slot. Shown when selection > 0                                                                                                                                                      | `leads-list.png`                               |
| `data-pagination.tsx`                                       | «1 à 10 sur 37 leads» left, numbered pages right. Stateless                                                                                                                                                                                       | lists                                          |
| `empty-state.tsx` / `loading-state.tsx` / `error-state.tsx` | The only three ways to show those states. Empty: icon tile, title, description, optional action. Error: same with «Réessayer» calling `reset` from the ErrorBoundary. Loading: skeleton rows (table variant) or a centred spinner (panel variant) | `leads-*.png` in `06-leads`                    |
| `score-badge.tsx`                                           | Martian Mono, 0–100. **≥75 cobalt fill + white text; 50–74 pale cobalt tint + cobalt text; <50 grey**. `size` sm/lg (the lead page shows 91 large with «sur 100»)                                                                                 | leads, run                                     |
| `found-marker.tsx`                                          | The citron square (8px, radius 2) with an `aria-label` «Nouveau». The only citron in the app UI                                                                                                                                                   | leads, run                                     |
| `status-select.tsx`                                         | **Not here yet**: lives in `leads` (one slice). Listed so nobody builds it twice                                                                                                                                                                  |
| `osm-attribution.tsx`                                       | Map icon + «Lieux : © les contributeurs d'OpenStreetMap, licence ODbL», link to `https://www.openstreetmap.org/copyright`, muted 13px                                                                                                             | run, leads, lead                               |
| `field-error.tsx`                                           | As `docs/06-ui.md` §5                                                                                                                                                                                                                             | forms                                          |
| `command-select.tsx`                                        | Searchable select; multi mode renders chips with a secondary mono hint (the OSM tag) and an × per chip                                                                                                                                            | `04-icps` secteurs                             |
| `stat.tsx`                                                  | A key figure: value (Martian Mono 24) + label (13 muted). Used by the run usage card and the completed-run summary                                                                                                                                | run                                            |
| `relative-time.tsx`                                         | «il y a 2 h», «28 nov.», «Aujourd'hui, 17:42» through `useFormatter` and the named formats; `<time dateTime>`                                                                                                                                     | lists                                          |

Toasts: `sonner` themed from tokens. Success toasts may carry an «Annuler» action (undo) or «Suivre» (link); error toasts are title + one line. See `toasts.png`.

## 6. App shell (`src/modules/dashboard/`)

Follow `docs/06-ui.md` §8 (start from `dashboard-01`, move the files, delete the demo files) with the **approved** content below, which replaces the earlier nav list in that doc:

- **Sidebar header:** Lqit mark + «Lqit» (Alexandria) and, under it, the user's company name (muted). Company name is wired in `03-business-profile`; until then the line isn't rendered.
- **Primary action:** full-width «Nouvelle recherche» button (cobalt, plus icon) → `/recherches/nouvelle`. Collapsed: icon only with tooltip.
- **Group «Prospection»:** Recherches (`/recherches`, activity icon), Leads (`/leads`, users icon), Profils cibles (`/icp`, target icon). Each item shows a count on the right (`SidebarMenuBadge`), wired by the branch that owns the data.
- **Group «Compte»:** Mon entreprise (`/entreprise`, building icon).
- **Footer:** a quota card «Recherches aujourd'hui · 1 sur 3» with a thin progress bar (wired in `05-lead-searches`; hidden until then), then `NavUser` (avatar initials, name, email, chevrons; menu with «Se déconnecter», wired in `02-auth`; hidden until then).
- **Header:** `SidebarTrigger`, a vertical separator, the **breadcrumb** («Recherches › Cafés à emporter, Casablanca»). No other header content.
- **Breadcrumb mechanism:** a parallel route slot `src/app/(dashboard)/@breadcrumb/` with `default.tsx` → `null` and one thin `page.tsx` per route that renders `<Breadcrumbs items={…} />` from `modules/dashboard/ui/breadcrumbs.tsx`. A detail crumb (a name) is a small client component in the owning slice that reads the same `getOne` options the page prefetched with `useQuery` and shows a skeleton word until hydrated. Check the parallel-routes docs in `node_modules/next/dist/docs/` first; if the docs advise against this for breadcrumbs, stop and say why.
- **Behaviour:** `collapsible="icon"` (52px rail, tooltips), `Ctrl/⌘+B`, cookie-persisted state (shadcn default), Sheet under 768px that closes on navigation.
- `DASHBOARD_NAV_ITEMS` in `modules/dashboard/constants.ts`: `{ href, labelKey, icon, countKey? }`, typed routes. `isActiveHref` unit-tested (exact or `${href}/` prefix; `/recherches/nouvelle` highlights Recherches).
- **Demo banner slot:** `SiteHeader` renders `children` under the header bar for a full-width banner (used in `07-demo-and-limits`). Nothing in it yet.

## 7. Routes in this branch

| Route         | File                                      | Content                                                                                                                                                                                                                                                                                                                            |
| ------------- | ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/`           | `src/app/page.tsx`                        | `redirect("/recherches")`. The `00-foundation` home view is deleted                                                                                                                                                                                                                                                                |
| `/recherches` | `src/app/(dashboard)/recherches/page.tsx` | Placeholder until `05`: `PageHeader` «Recherches» + `EmptyState` (queryless, Server Component)                                                                                                                                                                                                                                     |
| `/systeme`    | `src/app/(dashboard)/systeme/page.tsx`    | **Dev-only** design-system page: `notFound()` when `env.NODE_ENV === "production"`. Shows every variant from §4–5 with French sample data (the board's examples), light and dark side by side. It also keeps the `health.check` prefetch + `useSuspenseQuery` that proves hydration (moved from the old home view). Not in the nav |

No auth yet: the shell renders for anyone. `proxy.ts` is untouched.

## 8. Copy

All shell and composite strings go in `fr.json` under `dashboard.*` and `common.*` (`common.actions.cancel`, `common.actions.retry`, `common.pagination.range` = «{from} à {to} sur {total} {noun}», `common.selection.count`, `common.osm.attribution`…). Copy is in `design/lqit-screens-v1.html`; use it verbatim. Load `french-copy-quality` for anything the design doesn't spell out.

## 9. What this branch must NOT do

No Better Auth, no tables, no tRPC procedures beyond `health`, no feature screens, no Radix or vaul, no edits to `components/ui/` beyond tokens and variants, no paid font or icon service (Google Fonts through `next/font` and `lucide-react` only).

## 10. Acceptance

**What the agent checks** (paste the output summary)

1. `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, `pnpm test:e2e` clean.
2. Unit tests: `isActiveHref`, score band function (`getScoreBand(74) === "medium"`, `75 → "high"`, `49 → "low"`), `clampPage` if moved.
3. Smoke test grows: `/recherches` renders the shell in French; the sidebar collapses with `Control+B`; `/systeme` hydrates `health` with zero `/api/trpc` calls on first paint; at 390px wide the sidebar is a Sheet.
4. `grep -rn "@radix-ui\|vaul\|asChild" src package.json` returns nothing.
5. A Playwright screenshot of `/systeme` and `/recherches` (desktop + 390px) attached to the reply, for the human to compare.

**What only the human can check** (state these, never claim them)

1. The shell matches `shell-desktop.png`, `shell-collapsed.png`, `shell-mobile-sheet.png`; toasts and the confirm dialog match `toasts.png` and `confirm-dialog.png`.
2. `/systeme` looks like the brand board in light and dark.
3. Keyboard: tab through the sidebar and `/systeme`; every control has a visible cobalt focus ring.
4. Fonts load with no layout shift; no request goes anywhere but the app (next/font self-hosts).

## 11. Hand-off to Abdelhadi (he does all version control)

Never run a git or gh write command (the hook blocks them; AGENTS.md §4 rule 10). When the done checklist passes, **stop and tell Abdelhadi the branch is ready to commit**, with:

1. `git status --short` and `git diff --stat` output.
2. The changed files grouped into the commits below, each with its suggested message (migrations always in the same commit as `schema.ts`).
3. The done checklist as Markdown, ready to paste into his PR description.

Abdelhadi stages, commits, pushes, opens the PR and merges himself.

Suggested commit messages: `feat(ui): lqit theme and fonts` → `feat(ui): shadcn components and variants` → `feat(ui): shared composites` → `feat(dashboard): app shell, sidebar and breadcrumb` → `feat(ui): dev design-system page`.
