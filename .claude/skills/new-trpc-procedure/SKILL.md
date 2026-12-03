---
name: new-trpc-procedure
description: Add a tRPC v11 procedure to a Lqit slice with the right auth tier, a user-scoped Drizzle query, a Zod input from schemas.ts, mapped errors and the client invalidation list. Use whenever a procedure is added or changed in src/modules/*/server/procedures.ts.
---

# New tRPC procedure

Follows `docs/04-slice.md` §2 and `docs/03-trpc.md`. Answer these before writing:

1. **Query or mutation?** Reads are queries. Anything that writes, or starts a background run, is a mutation.
2. **Tier.** Anything touching user data: `protectedProcedure`. `baseProcedure` only for genuinely public data (none in v1). There is no premium or admin tier.
3. **Input.** A schema exported from the slice's `schemas.ts`. Never an inline `z.object` for anything a form also sends.
4. **Which tables**, and is there a constraint that can fail (unique, check) → which `TRPCError` code and message key.
5. **Does it start AI work?** Then it triggers a Trigger.dev task and returns (`docs/05-ai-agent.md` §5–6). It never awaits a model.

## Templates

### Query — one row

```ts
getOne: protectedProcedure.input(<domain>IdSchema).query(async ({ ctx, input }) => {
  const [row] = await db
    .select({ ...getTableColumns(<table>) /* , derivedCount: db.$count(...) */ })
    .from(<table>)
    .where(and(eq(<table>.id, input.id), eq(<table>.userId, ctx.auth.user.id)));
  if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "errors.<routerKey>.notFound" });
  return row;
}),
```

### Query — list

```ts
getMany: protectedProcedure.input(<domain>GetManySchema).query(async ({ ctx, input }) => {
  const { page, pageSize, search, status } = input;
  const where = and(
    eq(<table>.userId, ctx.auth.user.id),
    search ? ilike(<table>.name, `%${search}%`) : undefined,
    status ? eq(<table>.status, status) : undefined,
  );
  const items = await db.select().from(<table>).where(where)
    .orderBy(desc(<table>.createdAt), desc(<table>.id))
    .limit(pageSize).offset((page - 1) * pageSize);
  const [total] = await db.select({ count: count() }).from(<table>).where(where);
  return { items, total: total.count, totalPages: Math.ceil(total.count / pageSize) };
}),
```

### Mutation — write

```ts
update: protectedProcedure.input(<domain>UpdateSchema).mutation(async ({ ctx, input }) => {
  const { id, ...values } = input;
  try {
    const [row] = await db.update(<table>).set(values)
      .where(and(eq(<table>.id, id), eq(<table>.userId, ctx.auth.user.id)))
      .returning();
    if (!row) throw new TRPCError({ code: "NOT_FOUND", message: "errors.<routerKey>.notFound" });
    return row;
  } catch (error) {
    if (isUniqueViolation(error)) {   // src/lib/db-errors.ts, checks code "23505"
      throw new TRPCError({ code: "CONFLICT", message: "errors.<routerKey>.duplicate" });
    }
    throw error;
  }
}),
```

### Mutation — start a run

```ts
create: protectedProcedure.input(leadSearchFormSchema).mutation(async ({ ctx, input }) => {
  // 1. caps checked here in SQL: demo account (no live runs), per-user and global daily caps → FORBIDDEN + message key
  // 2. insert the row scoped to ctx.auth.user.id, status "queued"
  // 3. const handle = await tasks.trigger<typeof runLeadSearch>("run-lead-search", { searchId, userId });
  // 4. save handle.id on the row (scoped update)
  // 5. return { searchId, runId: handle.id, publicAccessToken: handle.publicAccessToken }
}),
```

## Rules to check before you finish

- [ ] `protectedProcedure`, and **every** `where` (select, update, delete, subquery) has `eq(<table>.userId, ctx.auth.user.id)`.
- [ ] `userId`, `status`, timestamps and costs come from `ctx` or defaults, never from `input`.
- [ ] Errors are `TRPCError` with a real code and a message **key** that exists in `src/messages/fr.json`.
- [ ] Derived values computed in SQL. No N+1 loops (Neon HTTP: one round trip per statement).
- [ ] The return type is what the UI needs; `types.ts` picks it up through inference (add an alias there if the UI uses it).
- [ ] A test in `server/procedures.test.ts`: another user gets `NOT_FOUND`.
- [ ] **Write the invalidation list** for the client: which `queryFilter()`s the mutation's `onSuccess` must invalidate (this slice's list and detail, plus counters in other slices). Put it in your reply.
