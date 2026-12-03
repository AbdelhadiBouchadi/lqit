import "server-only";

import { drizzle } from "drizzle-orm/neon-http";

import { env } from "@/env";

import * as schema from "./schema";

/**
 * Neon over HTTP, pooled URL. One HTTP round trip per statement and NO interactive transactions:
 * invariants that must hold under concurrency are database constraints (docs/01-database.md §1).
 * Imported only by server code: src/trpc/init.ts, src/modules/*\/server/**, src/trigger/**, seed.ts, route handlers.
 */
export const db = drizzle(env.DATABASE_URL, { schema });
