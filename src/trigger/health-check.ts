import { logger, task } from "@trigger.dev/sdk";

/** Run it from the dashboard's Test page while `pnpm trigger:dev` runs, to check the wiring end to end. */
export const healthCheck = task({
  id: "health-check",
  maxDuration: 30,
  run: async () => {
    logger.info("Lqit health check");
    return { ok: true as const };
  },
});
