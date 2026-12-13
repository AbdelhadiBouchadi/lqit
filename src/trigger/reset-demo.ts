import { logger, schedules } from "@trigger.dev/sdk";

import { resetDemo } from "@/database/seed-demo";

// the demo is a shared public account: each night it goes back to its seeded state, whatever visitors changed.
// One declarative schedule, production only; the free plan allows 10 per project
export const resetDemoTask = schedules.task({
  id: "reset-demo",
  cron: { pattern: "0 4 * * *", timezone: "Africa/Casablanca", environments: ["PRODUCTION"] },
  maxDuration: 120,
  retry: { maxAttempts: 2, minTimeoutInMs: 30_000 },
  run: async (payload) => {
    const result = await resetDemo({ now: payload.timestamp });
    logger.info("demo reset", { ...result });
    return result;
  },
});
