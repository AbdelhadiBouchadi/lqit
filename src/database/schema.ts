/**
 * ALL tables of the app live in this one file (docs/01-database.md). No tables yet: they arrive with their branch
 * (Better Auth in 02-auth, business_profiles in 03, icps in 04, lead searches and leads in 05, lead_events in 06).
 *
 * Conventions every table follows:
 * - id: `text("id").primaryKey().$defaultFn(() => nanoid())`. Never `serial`.
 * - Every domain table has `userId` → `user.id` with `onDelete: "cascade"`: tenancy is a column.
 * - `createdAt` and `updatedAt`: `timestamp(..., { withTimezone: true }).notNull().defaultNow()`;
 *   `updatedAt` also `.$onUpdate(() => new Date())`. Store UTC, render Africa/Casablanca.
 * - States are `pgEnum`s with English snake_case values; French is presentation only.
 * - Structured AI output is `jsonb` typed with `.$type<z.infer<typeof schema>>()`.
 * - Nullable means "not yet known"; never "" or 0 as unknown. No money columns.
 * - Containment FKs cascade, reference FKs `set null`.
 * - An index on every filtered or sorted column; list indexes start with `user_id`.
 *
 * Workflow, always: edit this file → `pnpm db:generate` → read the SQL → `pnpm db:migrate`
 * → Abdelhadi commits this file and the migration together. Never `drizzle-kit push`.
 *
 * Hand-written SQL (extensions, expression indexes, CHECKs) goes in a custom migration:
 * `pnpm db:generate --custom --name=<name>`. The first one, 0000, enables pg_trgm.
 */
export {};
