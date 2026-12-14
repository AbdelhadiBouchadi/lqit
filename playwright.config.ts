import { defineConfig, devices } from "@playwright/test";
import { config } from "dotenv";

// specs read the demo variables when they are collected; values already exported win over the file
config({ path: ".env.local", quiet: true });

const isCI = !!process.env.CI;
const PORT = 3000;
const BASE_URL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: BASE_URL,
    // `pnpm test:e2e` passes --trace off; run `pnpm exec playwright test --trace on` to debug a failure.
    trace: "off",
    locale: "fr-MA",
    timezoneId: "Africa/Casablanca",
  },
  // Chromium only for the smoke test: one browser keeps CI inside the free Actions minutes.
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    // CI tests the production build; locally the dev server (and an already running one is reused).
    command: isCI ? "pnpm build && pnpm start" : "pnpm dev",
    url: BASE_URL,
    reuseExistingServer: !isCI,
    timeout: 180_000,
  },
});
