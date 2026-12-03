import { logger, task } from "@trigger.dev/sdk";

/**
 * Proves the Trigger.dev wiring (CLI → dev worker → dashboard) before any real task exists.
 * Run it from the dashboard's Test page while `pnpm trigger:dev` is running.
 */
export const healthCheck = task({
  id: "health-check",
  maxDuration: 30,
  run: async () => {
    logger.info("Lqit health check");
    return { ok: true as const };
  },
});
