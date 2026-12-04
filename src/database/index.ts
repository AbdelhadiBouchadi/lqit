import "server-only";

import { drizzle } from "drizzle-orm/neon-http";

import { env } from "@/env";

import * as schema from "./schema";

/**
 * neon-http: one round trip per statement and no interactive transactions, so invariants that must hold under
 * concurrency are database constraints.
 */
export const db = drizzle(env.DATABASE_URL, { schema });
