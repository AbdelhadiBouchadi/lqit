import { config } from "dotenv";
import { defineConfig } from "drizzle-kit";

// values live in .env.local (Next.js convention); `dotenv/config` alone only reads .env
config({ path: [".env.local", ".env"], quiet: true });

export default defineConfig({
  out: "./drizzle",
  schema: "./src/database/schema.ts",
  dialect: "postgresql",
  // unpooled URL: DDL needs a real session. Empty only for commands that never connect (generate, check)
  dbCredentials: { url: process.env.DATABASE_URL_UNPOOLED ?? "" },
  strict: true,
  verbose: true,
});
