import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

// The human keeps values in .env.local (Next.js convention); `dotenv/config` alone would only read .env.
config({ path: [".env.local", ".env"], quiet: true });

export default defineConfig({
  out: "./drizzle",
  schema: "./src/database/schema.ts",
  dialect: "postgresql",
  // Direct (unpooled) URL: DDL needs a real session. Config files are the one place outside src/env.ts
  // that read process.env (docs/01-database.md §2). Empty only for commands that never connect (generate, check).
  dbCredentials: { url: process.env.DATABASE_URL_UNPOOLED ?? "" },
  strict: true,
  verbose: true,
});
