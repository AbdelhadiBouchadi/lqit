import "server-only";

import { createTRPCOptionsProxy } from "@trpc/tanstack-react-query";
import { cache } from "react";

import { createTRPCContext } from "./init";
import { makeQueryClient } from "./query-client";
import { appRouter } from "./routers/_app";

/** One QueryClient per request, shared by every prefetch in that render. Pages use this, never makeQueryClient(). */
export const getQueryClient = cache(makeQueryClient);

/** The RSC proxy: `trpc.health.check.queryOptions()` calls the router in-process, no HTTP hop. */
export const trpc = createTRPCOptionsProxy({
  ctx: createTRPCContext,
  router: appRouter,
  queryClient: getQueryClient,
});
