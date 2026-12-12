import { defineConfig } from '@trigger.dev/sdk';

export default defineConfig({
  // Project ref from the Trigger.dev dashboard (Project settings). Not a secret.
  project: 'proj_pdnuobhmdxobilvqiumk',
  dirs: ['./src/trigger'],
  // Hard ceiling per run (seconds of compute). The free plan has $5 of compute a month: a runaway run must stop.
  maxDuration: 300,
  retries: {
    enabledInDev: false,
    default: {
      maxAttempts: 3,
      minTimeoutInMs: 1000,
      maxTimeoutInMs: 30_000,
      factor: 2,
      randomize: true,
    },
  },
  build: {
    // Tasks import `@/database`, which is guarded by `server-only`; this condition makes that import resolve.
    conditions: ['react-server'],
    // Stagehand reads its extension archive from its own package folder, which a bundle would move.
    external: ['@browserbasehq/stagehand'],
  },
});
