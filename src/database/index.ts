import "server-only";

import { drizzle } from "drizzle-orm/neon-http";

import { env } from "@/env";

import * as schema from "./schema";

// neon-http has no interactive transactions; a db.batch is one transaction, and READ COMMITTED is set here, not left
// to the server: each statement of a batch then sees what other transactions committed before it started
export const db = drizzle({ connection: { connectionString: env.DATABASE_URL, isolationLevel: "ReadCommitted" }, schema });
