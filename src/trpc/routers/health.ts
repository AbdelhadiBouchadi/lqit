import { baseProcedure, createTRPCRouter } from "../init";

/**
 * Proves the plumbing before any slice exists: server prefetch → dehydrate → hydrate,
 * and the superjson round trip (`at` must arrive in the browser as a Date, not a string).
 * The only router allowed outside src/modules/.
 */
export const healthRouter = createTRPCRouter({
  check: baseProcedure.query(() => ({ ok: true as const, at: new Date() })),
});
