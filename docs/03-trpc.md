# 03 — tRPC v11, hydration and Next.js 16 pages

Five files in `src/trpc/`. Their jobs don't overlap; don't merge them. Use the `@trpc/tanstack-react-query` integration (`useTRPC()` + `queryOptions()`), **never** the legacy `@trpc/react-query` (a hook blocks it).

## 1. `src/trpc/init.ts` — context and tiers

```ts
import "server-only";
import { initTRPC, TRPCError } from "@trpc/server";
import { headers } from "next/headers";
import { cache } from "react";
import superjson from "superjson";
// import { auth } from "@/lib/auth";   ← from branch 02-auth

/** Built once per request; cache() dedupes it across the RSC render and the HTTP handler. */
export const createTRPCContext = cache(async () => {
  const requestHeaders = await headers();
  // 02-auth: const session = await auth.api.getSession({ headers: requestHeaders });
  const session = null as null | { user: { id: string } }; // replaced in 02-auth
  void requestHeaders;
  return { session };
});

export type TRPCContext = Awaited<ReturnType<typeof createTRPCContext>>;

const t = initTRPC.context<TRPCContext>().create({ transformer: superjson });

export const createTRPCRouter = t.router;
export const createCallerFactory = t.createCallerFactory;
export const baseProcedure = t.procedure;
export const protectedProcedure = baseProcedure.use(async ({ ctx, next }) => {
  if (!ctx.session) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "errors.auth.sessionExpired" });
  }
  return next({ ctx: { ...ctx, auth: ctx.session } });
});
```

- **superjson on both ends** (here and `client.tsx`, and in `dehydrate`/`hydrate`). Rows carry `Date`s; one-sided transformers corrupt data silently.
- Never export the raw `t`.

## 2. `src/trpc/query-client.ts`

```ts
import { defaultShouldDehydrateQuery, QueryClient } from "@tanstack/react-query";
import superjson from "superjson";

export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { staleTime: 30 * 1000 },
      dehydrate: {
        serializeData: superjson.serialize,
        shouldDehydrateQuery: (query) =>
          defaultShouldDehydrateQuery(query) || query.state.status === "pending",
      },
      hydrate: { deserializeData: superjson.deserialize },
    },
  });
}
```

Never set `staleTime` to 0: the client would refetch everything the server just sent.

## 3. `src/trpc/server.tsx` — the RSC proxy

```tsx
import "server-only";
import { createTRPCOptionsProxy } from "@trpc/tanstack-react-query";
import { cache } from "react";
import { createTRPCContext } from "./init";
import { makeQueryClient } from "./query-client";
import { appRouter } from "./routers/_app";

export const getQueryClient = cache(makeQueryClient);

export const trpc = createTRPCOptionsProxy({
  ctx: createTRPCContext,
  router: appRouter,
  queryClient: getQueryClient,
});
```

## 4. `src/trpc/client.tsx` — the browser provider

```tsx
"use client";
import type { QueryClient } from "@tanstack/react-query";
import { QueryClientProvider } from "@tanstack/react-query";
import { createTRPCClient, httpBatchLink } from "@trpc/client";
import { createTRPCContext } from "@trpc/tanstack-react-query";
import { useState } from "react";
import superjson from "superjson";
import { makeQueryClient } from "./query-client";
import type { AppRouter } from "./routers/_app";

export const { TRPCProvider, useTRPC } = createTRPCContext<AppRouter>();

let browserQueryClient: QueryClient | undefined;
function getQueryClient() {
  if (typeof window === "undefined") return makeQueryClient();
  return (browserQueryClient ??= makeQueryClient());
}

export function TRPCReactProvider({ children }: Readonly<{ children: React.ReactNode }>) {
  const queryClient = getQueryClient();
  const [trpcClient] = useState(() =>
    createTRPCClient<AppRouter>({
      links: [httpBatchLink({ url: "/api/trpc", transformer: superjson })],
    }),
  );
  return (
    <QueryClientProvider client={queryClient}>
      <TRPCProvider trpcClient={trpcClient} queryClient={queryClient}>
        {children}
      </TRPCProvider>
    </QueryClientProvider>
  );
}
```

The browser singleton is load-bearing: `useState(() => makeQueryClient())` loses the cache if the first render suspends. On the server the client only runs during SSR of client components, so a relative URL is enough; if a server-side fetch ever needs it, build it from `VERCEL_URL`.

## 5. Router composition, HTTP edge, `health`

```ts
// src/trpc/routers/_app.ts — the ONLY place slices are registered
import { createTRPCRouter } from "../init";
import { healthRouter } from "./health";

export const appRouter = createTRPCRouter({
  health: healthRouter,
  // businessProfile: businessProfileRouter,   ← one line per slice
});
export type AppRouter = typeof appRouter;
```

`health` (a `baseProcedure` returning `{ ok: true, at: new Date() }`) exists from `00-foundation` so the hydration flow and the superjson round trip are testable before any slice. It's the only router allowed outside `src/modules/`.

```ts
// src/app/api/trpc/[trpc]/route.ts
import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { createTRPCContext } from "@/trpc/init";
import { appRouter } from "@/trpc/routers/_app";

const handler = (req: Request) =>
  fetchRequestHandler({ endpoint: "/api/trpc", req, router: appRouter, createContext: createTRPCContext });
export { handler as GET, handler as POST };
```

## 6. The rendering hierarchy (every route, no deviation)

The same layers as DentaFlow: route-group layouts are thin and render **shells from the slices**; pages read the session, prefetch and render a view; views own loading and error.

```
src/app/(auth)/layout.tsx          getSession → redirect if signed in → <AuthShell> (modules/auth/ui)
  └─ connexion/page.tsx            metadata → <SignInView /> (Server Component) → <SignInForm /> ("use client")
src/app/(dashboard)/layout.tsx     prefetch what the shell shows → HydrationBoundary → <DashboardShell> (modules/dashboard/ui)
  └─ leads/page.tsx                metadata → searchParams → session → redirect → prefetch → HydrationBoundary
                                     ├─ <LeadsListHeader />  (inside the boundary, outside Suspense)
                                     └─ Suspense > ErrorBoundary > <LeadsView /> ("use client", useSuspenseQuery)
```

### 6.1 Page

```tsx
// src/app/(dashboard)/leads/page.tsx
import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { ErrorBoundary } from "react-error-boundary";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import type { SearchParams } from "nuqs/server";

import { auth } from "@/lib/auth";
import { AUTH_SIGN_IN_PATH } from "@/modules/auth/constants";
import { loadSearchParams } from "@/modules/leads/params"; // THIS slice's loader
import LeadsListHeader from "@/modules/leads/ui/list-header";
import LeadsView, { LeadsViewError, LeadsViewLoading } from "@/modules/leads/ui/views/leads-view";
import { getQueryClient, trpc } from "@/trpc/server";

export const generateMetadata = async (): Promise<Metadata> => {
  const t = await getTranslations("leads.list");
  return { title: t("metaTitle") }; // root layout: title.template "%s · Lqit"
};

interface Props {
  searchParams: Promise<SearchParams>;
}

/** A routing shell: session, await searchParams, prefetch, render the slice's view. */
const LeadsPage = async ({ searchParams }: Props) => {
  const filters = await loadSearchParams(searchParams);

  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) redirect(AUTH_SIGN_IN_PATH);

  const queryClient = getQueryClient();
  void queryClient.prefetchQuery(trpc.leads.getMany.queryOptions({ ...filters }));
  // …and every query the list header uses (filter options: ICPs, searches)
  void queryClient.prefetchQuery(trpc.icps.getOptions.queryOptions());

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <LeadsListHeader />
      <Suspense fallback={<LeadsViewLoading />}>
        <ErrorBoundary fallback={<LeadsViewError />}>
          <LeadsView />
        </ErrorBoundary>
      </Suspense>
    </HydrationBoundary>
  );
};

export default LeadsPage;
```

`PageProps<"/leads/[leadId]">` (global, typed routes) may replace the `Props` interface.

### 6.2 Route-group layouts render slice shells

- A layout file contains **no layout JSX of its own**: it returns a shell from a slice (`modules/auth/ui/auth-shell.tsx`, `modules/dashboard/ui/dashboard-shell.tsx`). Shells are Server Components, structural only, no session check.
- `(auth)/layout.tsx` is the one layout that redirects: it sends an already signed-in user onward (`docs/02-auth.md` §5.1).
- `(dashboard)/layout.tsx` may **prefetch what the shell itself renders** (for Lqit: `dashboard.getSummary`, holding the company name, nav counts, today's usage and `isDemo`), so the shell's first paint makes no `/api/trpc` call. It reads the session **only** to skip protected prefetches when there's none (a protected prefetch without a session would stream an `UNAUTHORIZED`); it never redirects, the pages do. The shell reads that data with `useQuery` and exactly the same options.

```tsx
// src/app/(dashboard)/layout.tsx
const DashboardLayout = async ({ children }: Props) => {
  const session = await auth.api.getSession({ headers: await headers() });

  const queryClient = getQueryClient();
  if (session) {
    void queryClient.prefetchQuery(trpc.dashboard.getSummary.queryOptions());
  }

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <DashboardShell>{children}</DashboardShell>
    </HydrationBoundary>
  );
};

export default DashboardLayout;
```

### 6.3 Rules

| # | Rule |
| --- | --- |
| 1 | `void prefetchQuery`, never `await` (pending queries dehydrate and stream) |
| 2 | Server input === client input. One extra field = a different key = a double fetch |
| 3 | `getQueryClient()` from `@/trpc/server`, never `makeQueryClient()` in a page |
| 4 | `HydrationBoundary > Suspense > ErrorBoundary > View`; the list header sits inside the boundary, outside `Suspense` |
| 5 | Views use `useSuspenseQuery` for prefetched data. `useQuery` only for non-prefetched data (typeahead, dialog options) and for shell data the layout prefetched |
| 6 | Views take ids, never data |
| 7 | Prefetch every query the view, its children and the list header call |
| 8 | **A view that issues no query is a Server Component** with no Loading/Error pair; the client boundary sits as low as possible (the form, the button). Data views are `"use client"` with the pair |
| 9 | Every page sets its title through `generateMetadata` + `getTranslations` |
| 10 | Pages, layouts, views and shells: `const X = async (…) => {…}; export default X;`. Forms, hooks and parts: named arrow exports. Component props: `interface Props` |

## 7. Next.js 16 rules

- `params`, `searchParams`, `cookies()`, `headers()`, `draftMode()` are Promises: always `await`. Route handler `params` too.
- `src/proxy.ts` with `export function proxy` (cookie presence only, narrow matcher, exact-path allowlist: `docs/02-auth.md` §4). `middleware.ts` is deprecated and blocked.
- **`cacheComponents` stays off.** `create-next-app` 16.4 turns it on by default; `00-foundation` scaffolds with `--no-cache-components`. Reason: every page reads `headers()` at the top for the session, which Cache Components forbids outside `<Suspense>`. Adopting it later is a deliberate migration branch, not a side effect.
- `typedRoutes: true` in `next.config.ts`.
- `next lint` no longer exists: lint is `eslint .` with the flat config.
- Read `node_modules/next/dist/docs/` before using any Next API you haven't used in this repo.

## 8. Types — inference only

```ts
// src/modules/leads/types.ts
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "@/trpc/routers/_app";

type LeadsOutputs = inferRouterOutputs<AppRouter>["leads"];
export type LeadGetMany = LeadsOutputs["getMany"]["items"];
export type LeadListItem = LeadGetMany[number];
export type LeadGetOne = LeadsOutputs["getOne"];

/** Mirrors the lead_status pgEnum, kept in lockstep. */
export enum LeadStatus { New = "new", Qualified = "qualified", Contacted = "contacted", Won = "won", Lost = "lost", Discarded = "discarded" }
```

Inputs: `z.input<typeof schema>` (form values) and `z.output<typeof schema>` (procedure values) from `schemas.ts`. The only hand-declared types allowed are enums mirroring `pgEnum`s and component props that are ids or callbacks.

## 9. Error code → UI

| Code | Client behaviour |
| --- | --- |
| `UNAUTHORIZED` | ErrorBoundary fallback with a sign-in link |
| `FORBIDDEN` | Toast; the demo cap uses this with its own message |
| `NOT_FOUND` | ErrorBoundary not-found state (queries), toast (mutations). "Not yours" is also `NOT_FOUND` |
| `CONFLICT` | Toast with the mapped message |
| `BAD_REQUEST` | Should be unreachable: forms validate with the same schema first |
