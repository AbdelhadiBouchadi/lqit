# 00 — Checklist: adding or changing a slice

Follow in order. Each step typechecks (`pnpm typecheck`) before the next. The `new-module` skill scaffolds steps 4 to 10; this list is still the contract.

## Database
1. Add the table to `src/database/schema.ts` (`docs/01-database.md` §3): `text` id + `nanoid()`, **`userId` FK `onDelete: "cascade"`**, `createdAt`/`updatedAt` `defaultNow()`, `pgEnum` for every state, an index on every column you filter or sort by, a composite index starting with `user_id` for list queries.
2. `pnpm db:generate` → **read the generated SQL** → `pnpm db:migrate`. **Never `push`.** A constraint Drizzle can't express goes in a hand-written migration (`pnpm db:generate --custom --name=<name>`).
3. Extend `src/database/seed.ts` so the table has realistic Moroccan rows. A screen built against an empty table can't be verified.

## Slice contracts
4. `schemas.ts`: `<domain>FormSchema`, then `<domain>UpdateSchema = form.extend({ id })`. Zod messages are **message keys** (`docs/08-i18n.md` §5), never raw text.
5. `server/procedures.ts`: `getOne`, `getMany`, `create`, `update`, `remove` as needed. **Every one is `protectedProcedure` and every `where` has `eq(table.userId, ctx.auth.user.id)`.** `getMany` returns `{ items, total, totalPages }`. Derived values in SQL. Postgres constraint errors mapped to `TRPCError` with a message key.
6. Register the router in `src/trpc/routers/_app.ts`: one line.
7. `types.ts`: `<Domain>GetOne`, `<Domain>GetMany` (the items array) from `inferRouterOutputs<AppRouter>`, plus a TS enum mirroring each `pgEnum`.
8. `constants.ts`: enum → message key maps (`LEAD_STATUS_LABEL_KEYS`), option arrays, slice limits.

## URL state
9. `params.ts`: nuqs parsers + `createLoader`.
10. `hooks/use-<domain>-filters.ts`: **the same parsers, the same defaults** (import them from `params.ts`, don't retype them).

## UI
11. **Open `prompt_material/<branch>/` — the PNGs and `screens.md` — and match the reference** (full design: `design/lqit-screens-v1.html`). No approved design ⇒ stop and ask.
12. `ui/columns.tsx`: `ColumnDef<<Domain>GetMany[number]>[]`, headers through `useTranslations`, dates and numbers through `useFormatter()` with the named formats (`docs/08-i18n.md` §4).
13. `ui/views/<domain>-view.tsx`: a **data view** is `"use client"`, `useSuspenseQuery`, `const <Domain>View = …; export default <Domain>View;` plus named `<Domain>ViewLoading` / `<Domain>ViewError`; page out of range ⇒ `clampPage` + `startTransition` URL fix. A **queryless view** (static or form-only) stays a Server Component with no loading/error exports (`docs/04-slice.md` §4).
14. `ui/views/<domain>-id-view.tsx`: takes the id only, `useSuspenseQuery` on `getOne`, its own loading/error exports.
15. `ui/<domain>-form.tsx`: one form, `initialValues` toggles edit mode, `zodResolver(<domain>FormSchema)`, `Controller` + shadcn `Field` family, errors through `components/shared/field-error.tsx`, `isPending` held until navigation/`router.refresh()` finishes (`docs/04-slice.md` §6).
16. `ui/new-<domain>-dialog.tsx` + `ui/update-<domain>-dialog.tsx`: both through `ResponsiveDialog`.
17. `ui/list-header.tsx`: title, «Nouveau …» button, filters, «Effacer les filtres». Rendered by the page **inside** `HydrationBoundary`, **outside** `Suspense`; any query it reads is prefetched by the page too.

## Routes
18. `src/app/(dashboard)/<french-segment>/page.tsx`: `generateMetadata` (title from `getTranslations`) → `await searchParams` → **this slice's** `loadSearchParams` → session → `redirect(AUTH_SIGN_IN_PATH)` → `getQueryClient()` → `void prefetchQuery` (list + header queries) → `HydrationBoundary > ListHeader + Suspense > ErrorBoundary > View` (`docs/03-trpc.md` §6). Default export `const <Domain>Page = async (…) => …`.
19. Detail page `[<domain>Id]/page.tsx`: `await params`, same flow with `getOne`.
20. Add the segment to `proxy.ts`'s matcher and an entry to `DASHBOARD_NAV_ITEMS` (`docs/06-ui.md` §8).

## Verify — what you can check
21. `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, `pnpm test:e2e` clean.
22. Every mutation's `onSuccess` invalidates the list, the detail and every derived counter it touched. **List them in your reply.**
23. `grep -rn "interface \|type .* = {" src/modules/<domain>/types.ts` returns nothing hand-written.

## Verify — what only the human can check (state these, never claim them)
24. Load the list page with filters in the URL: zero `/api/trpc` calls on first paint.
25. Sign in as a second user: none of the first user's rows are visible, and opening one by URL gives the not-found state.
26. Every visible string is French and reads natively.
27. The screen matches `prompt_material/<branch>/`.
