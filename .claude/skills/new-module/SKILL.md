---
name: new-module
description: Scaffold a new vertical slice in src/modules/<domain>/ for Lqit (table, migration, schemas, procedures, types, params, filters hook, view skeletons, route). Use when a prompt file or the human asks for a new module, slice or domain.
---

# New module (vertical slice)

Scaffolds a slice that follows `docs/00-checklist.md`, `docs/04-slice.md` and AGENTS.md. The checklist stays the contract: this skill only makes the first pass fast and identical every time.

## Inputs to settle first

Ask, or read from the branch's prompt file, before writing anything:

1. **Domain name** in kebab-case (`lead-searches`), its router key in camelCase (`leadSearches`), its table name in snake_case plural (`lead_searches`).
2. **Columns**, each with type, nullability and whether it's filtered or sorted (→ index).
3. **States** (→ `pgEnum`, English snake_case values).
4. **Procedures** needed (`getOne`, `getMany`, `create`, `update`, `remove`, others).
5. **French route segment** (`/recherches`) and whether the slice has a detail page.
6. **The approved design** in `prompt_material/<branch>/`. No design ⇒ scaffold everything except `ui/`, then stop and ask.

## Steps (typecheck after each group)

### 1. Database
- Add the table to `src/database/schema.ts`: `id` text + `nanoid()`, `userId` → `user.id` cascade, columns, `createdAt`/`updatedAt` with timezone and `defaultNow()` (`updatedAt` also `$onUpdate`), `pgEnum`s declared above the table, indexes in the table's third argument with a composite starting with `user_id` for the list sort.
- `pnpm db:generate` → open the new SQL file and **read it** → `pnpm db:migrate`. Never push.
- Extend `src/database/seed.ts` with realistic Moroccan rows covering every enum value.

### 2. Contracts — create these files

```
src/modules/<domain>/
├── constants.ts          enum → message-key maps, option arrays, slice limits
├── schemas.ts            <domain>FormSchema, <domain>UpdateSchema = form.extend({ id }), idSchema, getManySchema
├── types.ts              inferRouterOutputs only + TS enums mirroring pgEnums
├── params.ts             nuqs parsers (from "nuqs/server") + createLoader
├── hooks/use-<domain>-filters.ts   "use client"; useQueryStates(<parsers imported from params.ts>)
└── server/procedures.ts  <domain>Router — use the new-trpc-procedure skill for each procedure
```

Then one line in `src/trpc/routers/_app.ts`.

`types.ts` template:

```ts
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "@/trpc/routers/_app";

type Outputs = inferRouterOutputs<AppRouter>["<routerKey>"];
export type <Domain>GetMany = Outputs["getMany"]["items"];
export type <Domain>ListItem = <Domain>GetMany[number];
export type <Domain>GetOne = Outputs["getOne"];

/** Mirrors the <table>_status pgEnum, kept in lockstep. */
export enum <Domain>Status { /* … */ }
```

### 3. Messages
Add a `<routerKey>` namespace to `src/messages/fr.json`: page title, empty state, column headers, enum labels, form labels, errors (`errors.<routerKey>.notFound`, `.duplicate`). Load `french-copy-quality` and write native French.

### 4. UI (only with an approved design)
- `ui/views/<domain>-view.tsx`: data view (`"use client"`, `useSuspenseQuery`, named `<Domain>ViewLoading` / `<Domain>ViewError`, `clampPage`) or queryless Server Component view (`docs/04-slice.md` §4).
- `ui/views/<domain>-id-view.tsx` if there's a detail page.
- `ui/columns.tsx`, `ui/<domain>-form.tsx`, `ui/new-<domain>-dialog.tsx`, `ui/update-<domain>-dialog.tsx`, `ui/list-header.tsx`.
- Forms: `Controller` + shadcn `Field`, `components/shared/field-error.tsx`, pending held through navigation (`docs/04-slice.md` §6).
- Use `components/shared/` composites; never import `Dialog` directly.
- Export style: `const X = …; export default X;` for views and pages.
- Load `frontend-design` and `impeccable`, and match the PNG and its `.md`.

### 5. Routes
- `src/app/(dashboard)/<segment>/page.tsx` and `[<domain>Id]/page.tsx` following `docs/03-trpc.md` §6 exactly: `generateMetadata`, **this slice's** `loadSearchParams`, `redirect(AUTH_SIGN_IN_PATH)`, list header inside `HydrationBoundary` and outside `Suspense`.
- Add the segment to `src/proxy.ts`'s matcher and an entry to `DASHBOARD_NAV_ITEMS` (`docs/06-ui.md` §8).

### 6. Tests
- `server/procedures.test.ts`: user B gets `NOT_FOUND` on user A's row for getOne, update, remove.
- Unit tests for anything in `lib/`.
- Extend `e2e/smoke.spec.ts`: the list page renders in French with no first-paint `/api/trpc` call.

## Finish

Run the done checklist (AGENTS.md §6), list every mutation's invalidations, and state the human checks from `docs/00-checklist.md` §24–27.
