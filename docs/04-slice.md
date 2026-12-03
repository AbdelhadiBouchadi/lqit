# 04 — The slice: files and how they interlock

A slice is closed. The outside world touches it through two doors: its router (registered in `_app.ts`) and its exported views (imported by a page).

```
schema.ts (DB) ──getTableColumns, db.$count──► server/procedures.ts ──uses──► schemas.ts
                                                     │ return type                 │ same schema
                                                     ▼                             ▼
                                        types.ts (inferRouterOutputs)     ui/<domain>-form.tsx (zodResolver)
                                                     │
                                                     ▼
                                   ui/columns.tsx · ui/views/*.tsx
params.ts (server) ◄── same parsers ──► hooks/use-<domain>-filters.ts (client)
      └──► page prefetch input ─────── SAME KEY ───────► view query input
```

## 1. `schemas.ts`

```ts
import { z } from "zod";
import { DEFAULT_PAGE, DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE, MIN_PAGE_SIZE } from "@/constants";
import { IcpCompanySize } from "./types";

/** Trimmed text; "" (an untouched input) becomes null. */
const optionalText = (max: number) =>
  z.string().trim().max(max, { message: "validation.tooLong" }).nullish()
    .transform((v) => (v ? v : null));

export const icpFormSchema = z.object({
  name: z.string().trim().min(1, { message: "validation.required" }).max(80, { message: "validation.tooLong" }),
  industries: z.array(z.string().trim().min(1)).min(1, { message: "icps.validation.industriesRequired" }).max(10),
  companySize: z.enum(IcpCompanySize),
  locations: z.array(z.string().trim().min(1)).max(10),
  signals: optionalText(1000),
});

/** Update = form + id. Fields are never redeclared. */
export const icpUpdateSchema = icpFormSchema.extend({ id: z.string().min(1) });
export const icpIdSchema = z.object({ id: z.string().min(1) });

export const icpGetManySchema = z.object({
  search: z.string().trim().default(""),
  page: z.number().int().min(1).default(DEFAULT_PAGE),
  pageSize: z.number().int().min(MIN_PAGE_SIZE).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
});

export type IcpFormValues = z.input<typeof icpFormSchema>;
export type IcpValues = z.output<typeof icpFormSchema>;
```

- One schema, two consumers: the procedure's `.input()` and the form's `zodResolver`.
- Schemas describe **what the user may send**. `userId`, `status`, timestamps and usage counters are never in them.
- **Messages are i18n keys** (`validation.required`), rendered with `t(message)` by the shared `FieldError` wrapper (`components/shared/field-error.tsx`) (`docs/08-i18n.md` §5).
- Zod 4: `z.enum(TsEnum)` accepts a TS enum directly; `{ message }` or `{ error }` for custom messages. Check Context7 before using any other Zod API.
- AI structured-output schemas (`icpSuggestionSchema`, `leadExtractionSchema`, `leadScoreSchema`) live here too, with `.describe()` on every field: the description is the model's instruction.

## 2. `server/procedures.ts`

```ts
import { TRPCError } from "@trpc/server";
import { and, count, desc, eq, getTableColumns, ilike } from "drizzle-orm";
import { db } from "@/database";
import { icps, leads } from "@/database/schema";
import { createTRPCRouter, protectedProcedure } from "@/trpc/init";
import { icpFormSchema, icpGetManySchema, icpIdSchema, icpUpdateSchema } from "../schemas";

export const icpsRouter = createTRPCRouter({
  getOne: protectedProcedure.input(icpIdSchema).query(async ({ ctx, input }) => {
    const [icp] = await db
      .select({ ...getTableColumns(icps), leadCount: db.$count(leads, eq(leads.icpId, icps.id)) })
      .from(icps)
      .where(and(eq(icps.id, input.id), eq(icps.userId, ctx.auth.user.id)));
    if (!icp) throw new TRPCError({ code: "NOT_FOUND", message: "errors.icps.notFound" });
    return icp;
  }),

  getMany: protectedProcedure.input(icpGetManySchema).query(async ({ ctx, input }) => {
    const { search, page, pageSize } = input;
    const where = and(eq(icps.userId, ctx.auth.user.id), search ? ilike(icps.name, `%${search}%`) : undefined);
    const items = await db.select().from(icps).where(where)
      .orderBy(desc(icps.createdAt), desc(icps.id)).limit(pageSize).offset((page - 1) * pageSize);
    const [total] = await db.select({ count: count() }).from(icps).where(where);
    return { items, total: total.count, totalPages: Math.ceil(total.count / pageSize) };
  }),

  create: protectedProcedure.input(icpFormSchema).mutation(async ({ ctx, input }) => {
    const [created] = await db.insert(icps).values({ ...input, userId: ctx.auth.user.id }).returning();
    return created;
  }),

  update: protectedProcedure.input(icpUpdateSchema).mutation(async ({ ctx, input }) => {
    const { id, ...values } = input;
    const [updated] = await db.update(icps).set(values)
      .where(and(eq(icps.id, id), eq(icps.userId, ctx.auth.user.id))).returning();
    if (!updated) throw new TRPCError({ code: "NOT_FOUND", message: "errors.icps.notFound" });
    return updated;
  }),
});
```

| # | Rule |
| --- | --- |
| 1 | Every `where` includes `eq(table.userId, ctx.auth.user.id)`, on reads, updates, deletes |
| 2 | Tenancy in the `where`, not a post-fetch `if`. "Not yours" and "doesn't exist" are both `NOT_FOUND` |
| 3 | `getMany` returns `{ items, total, totalPages }`, never a bare array |
| 4 | `orderBy(desc(createdAt), desc(id))`: the id tiebreaker keeps paging stable |
| 5 | Optional filters: ternary to `undefined` inside `and(...)`. Never build SQL strings |
| 6 | List `where` and count `where` are the same `const` |
| 7 | Derived values in SQL (`db.$count`, `sql<number>`), never by counting rows in JS |
| 8 | `pageSize` bounded by the Zod schema |
| 9 | `userId`, `status`, timestamps come from `ctx` or defaults, never spread from input |
| 10 | A mutation that starts AI work **triggers a Trigger.dev task and returns**; it never awaits the AI |

## 3. `params.ts` and `hooks/use-<domain>-filters.ts`

```ts
// params.ts — server
import { createLoader, parseAsInteger, parseAsString, parseAsStringEnum } from "nuqs/server";
import { DEFAULT_PAGE } from "@/constants";
import { LeadStatus } from "./types";

export const leadsFilterParsers = {
  search: parseAsString.withDefault("").withOptions({ clearOnDefault: true }),
  page: parseAsInteger.withDefault(DEFAULT_PAGE).withOptions({ clearOnDefault: true }),
  status: parseAsStringEnum(Object.values(LeadStatus)),
  minScore: parseAsInteger.withDefault(0).withOptions({ clearOnDefault: true }),
};
export const loadSearchParams = createLoader(leadsFilterParsers);
```

```ts
// hooks/use-leads-filters.ts — client
"use client";
import { useQueryStates } from "nuqs";
import { leadsFilterParsers } from "../params";
export const useLeadsFilters = () => useQueryStates(leadsFilterParsers);
```

- The hook imports the parsers from `params.ts` (nuqs parsers from `nuqs/server` work on both sides), so the two halves of the query key can't drift.
- `clearOnDefault: true` on every parser. Filter and page state never live in `useState`.
- Any filter change that narrows results resets `page` to 1.
- Each page imports **its own slice's** loader.

## 4. Views

Two kinds (`docs/03-trpc.md` §6.3 rule 8):

- **Queryless views** (sign-in, a static settings card): Server Components, no Loading/Error pair. Only the interactive part (the form) is `"use client"`.
- **Data views**: `"use client"`, `useSuspenseQuery` with exactly the page's prefetch input, and named `<Domain>ViewLoading` / `<Domain>ViewError` exports.

```tsx
"use client";

import { useEffect, useTransition } from "react";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";

import DataPagination from "@/components/shared/data-pagination";
import { DataTable } from "@/components/shared/data-table";
import EmptyState from "@/components/shared/empty-state";
import ErrorState from "@/components/shared/error-state";
import LoadingState from "@/components/shared/loading-state";
import { DEFAULT_PAGE, DEFAULT_PAGE_SIZE } from "@/constants";
import { clampPage } from "@/lib/pagination";
import { useTRPC } from "@/trpc/client";
import { useLeadsFilters } from "../../hooks/use-leads-filters";
import { columns } from "../columns";

const LeadsView = () => {
  const trpc = useTRPC();
  const t = useTranslations("leads.list");
  const [filters, setFilters] = useLeadsFilters();
  const [, startTransition] = useTransition();

  // The same input the page prefetched, key for key.
  const { data } = useSuspenseQuery(trpc.leads.getMany.queryOptions({ ...filters }));

  // A page past the end (its last row was just deleted, or the link is stale)
  // moves to the last real page instead of showing an empty table.
  const clampedPage = clampPage(filters.page, data.totalPages);
  useEffect(() => {
    if (clampedPage !== filters.page) {
      startTransition(() => void setFilters({ page: clampedPage }));
    }
  }, [clampedPage, filters.page, setFilters]);

  const hasFilters = Boolean(filters.status || filters.search || filters.minScore);
  const isEmpty = data.items.length === 0;

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-y-4">
      {isEmpty ? (
        // Replaces the table: the DataTable's own empty row would say it twice.
        <EmptyState title={t("emptyTitle")} description={hasFilters ? t("emptyFiltered") : t("emptyDefault")} />
      ) : (
        <DataTable columns={columns} data={data.items} />
      )}
      {(!isEmpty || filters.page > DEFAULT_PAGE) && (
        <DataPagination
          page={filters.page}
          totalPages={data.totalPages}
          total={data.total}
          pageSize={DEFAULT_PAGE_SIZE}
          // startTransition keeps the current rows on screen instead of
          // falling back to the Suspense skeleton while the next page loads.
          onPageChange={(page) => startTransition(() => void setFilters({ page }))}
        />
      )}
    </div>
  );
};

export const LeadsViewLoading = () => {
  const t = useTranslations("leads.list");
  return <LoadingState title={t("loadingTitle")} description={t("loadingDescription")} />;
};

export const LeadsViewError = () => {
  const t = useTranslations("leads.list");
  return <ErrorState title={t("errorTitle")} description={t("errorDescription")} />;
};

export default LeadsView;
```

- Every URL change from a view (page, filter) goes through `startTransition`.
- `clampPage(page, totalPages)` lives in `src/lib/pagination.ts` (pure, unit-tested).
- The `useEffect` above is the allowed kind: it syncs the URL, it never fetches.
- Strings come from `useTranslations` (client) or `getTranslations` (server).

## 5. Mutations

```tsx
const trpc = useTRPC();
const queryClient = useQueryClient();
const t = useTranslations();

const updateStatus = useMutation(
  trpc.leads.updateStatus.mutationOptions({
    onSuccess: async (_, { id }) => {
      await queryClient.invalidateQueries(trpc.leads.getMany.queryFilter());
      await queryClient.invalidateQueries(trpc.leads.getOne.queryFilter({ id }));
      // + every counter or badge another slice shows
    },
    onError: (error) => toast.error(t(error.message)),
  }),
);
```

1. `onSuccess` invalidates **every** query the mutation could have changed (`queryFilter()` without input invalidates every key of that procedure). List them in your reply.
2. `onError` toasts the translated message; `error.data?.code` drives navigation. Never parse message text.
3. No `setQueryData`, no optimistic updates. Invalidate.

## 6. Forms

One form per slice, create and edit, keyed off `initialValues?: <Domain>GetOne`, with **react-hook-form's `Controller` rendering shadcn's `Field` family** (as in DentaFlow and the base-nova style):

```tsx
<form onSubmit={form.handleSubmit(onSubmit)} noValidate>
  <FieldGroup>
    <Controller
      control={form.control}
      name="name"
      render={({ field, fieldState }) => (
        <Field data-invalid={fieldState.invalid}>
          <FieldLabel htmlFor={field.name}>{t("name")}</FieldLabel>
          <Input {...field} id={field.name} disabled={isPending} aria-invalid={fieldState.invalid} />
          {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
        </Field>
      )}
    />
  </FieldGroup>
</form>
```

- `zodResolver(<domain>FormSchema)`; the same schema validates the procedure input.
- `FieldError` is imported from `@/components/shared/field-error` (a thin wrapper over the shadcn one that translates Zod message keys), never straight from `components/ui/field`.
- `InputGroup` for inputs with addons (reveal toggle, unit, prefix).
- **Pending state:** tRPC mutations use `mutation.isPending`, which disables submit **and** cancel. Flows that navigate after success (auth) keep their own `isPending` state, set before the request and cleared only on error, so the button keeps spinning during navigation (`docs/02-auth.md` §5.3).
- Two dialogs (`new-…`, `update-…`) wrap the form through `ResponsiveDialog`. Generic field components used by one slice stay in that slice's `ui/` (e.g. `PasswordField` in `auth`).

## 7. Cross-slice rules

Allowed: a slice's UI imports another slice's UI component; a view calls another slice's procedure through `useTRPC()`; procedures import any table from `schema.ts`; the `agent` slice's server functions are called by Trigger.dev tasks. Forbidden: importing another slice's `procedures.ts`; circular imports between slices.

## 8. Global constants

```ts
// src/constants.ts
export const DEFAULT_PAGE = 1;
export const DEFAULT_PAGE_SIZE = 20;
export const MIN_PAGE_SIZE = 1;
export const MAX_PAGE_SIZE = 100;
export const APP_TIME_ZONE = "Africa/Casablanca";
```
