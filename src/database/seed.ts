/**
 * Idempotent: fixed ids and `onConflictDoNothing()`, so running it twice changes nothing. Runs with the
 * `react-server` condition so `@/database`, guarded by `server-only`, can be imported outside Next.js.
 */
import { sql } from "drizzle-orm";

import { db } from "@/database";

const seed = async () => {
  // nothing to insert yet: prove the connection works and exit
  await db.execute(sql`select 1`);

};

seed()
  .then(() => {
    console.info("Seed: done (nothing to insert yet).");
  })
  .catch((error: unknown) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  });
