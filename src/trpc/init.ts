import 'server-only';

import { initTRPC, TRPCError } from '@trpc/server';
import { headers } from 'next/headers';
import { cache } from 'react';
import superjson from 'superjson';
import z, { ZodError } from 'zod';

// import { auth } from "@/lib/auth";   ← from branch 02-auth

/** The session slot. 02-auth replaces this with Better Auth's session type. */
type Session = { user: { id: string } };

/** Built once per request; cache() dedupes it across the RSC render and the HTTP handler. */
export const createTRPCContext = cache(async () => {
  const requestHeaders = await headers();
  // 02-auth: const session = await auth.api.getSession({ headers: requestHeaders });
  const session = null as Session | null;
  void requestHeaders;
  return { session };
});

export type TRPCContext = Awaited<ReturnType<typeof createTRPCContext>>;

// superjson here AND in client.tsx and query-client.ts: rows carry Dates; a one-sided transformer corrupts data silently.
const t = initTRPC.context<TRPCContext>().create({
  // MANDATORY — must match client.tsx and query-client.ts. All three or none.
  transformer: superjson,
  // A rejected `.input()` keeps its structured issues under `data.zodError`,
  // so the client can tell a validation failure from any other BAD_REQUEST.
  // Zod's own message is an English JSON dump and never reaches a user —
  // `getErrorMessage` (src/lib/errors.ts) replaces it with French copy.
  errorFormatter({ shape, error }) {
    return {
      ...shape,
      data: {
        ...shape.data,
        zodError:
          error.code === 'BAD_REQUEST' && error.cause instanceof ZodError
            ? z.flattenError(error.cause)
            : null,
      },
    };
  },
});

export const createTRPCRouter = t.router;
export const createCallerFactory = t.createCallerFactory;
export const baseProcedure = t.procedure;

/** Every procedure touching user data. Its `where` clauses use `ctx.auth.user.id`, never an input id. */
export const protectedProcedure = baseProcedure.use(async ({ ctx, next }) => {
  if (!ctx.session) {
    throw new TRPCError({
      code: 'UNAUTHORIZED',
      message: 'errors.auth.sessionExpired',
    });
  }
  return next({ ctx: { ...ctx, auth: ctx.session } });
});
