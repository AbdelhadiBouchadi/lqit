/**
 * The ONLY sanctioned fake data (docs/01-database.md §6). Run with `pnpm db:seed`.
 *
 * Idempotent: fixed ids and `onConflictDoNothing()`, so running it twice changes nothing.
 * It grows branch by branch: Moroccan businesses (Casablanca, Rabat, Tanger, Marrakech), +212 phones,
 * .ma domains, every enum value represented, long names to test truncation. In 07-demo-and-limits it also
 * creates the public demo account with finished runs.
 *
 * The script loads .env.local through Node's --env-file-if-exists and runs with the `react-server`
 * condition, so `@/database` (guarded by `server-only`) can be imported outside Next.js.
 */
import { sql } from "drizzle-orm";

import { db } from "@/database";

const seed = async () => {
  // 00-foundation: no tables yet. Prove the connection works and exit.
  await db.execute(sql`select 1`);

  // 02-auth onwards, one block per table, for example:
  // await db.insert(businessProfiles).values([...]).onConflictDoNothing();
};

seed()
  .then(() => {
    console.info("Seed: done (nothing to insert yet).");
  })
  .catch((error: unknown) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  });
