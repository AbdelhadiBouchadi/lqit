import { logger } from "@trigger.dev/sdk";

import { missingProviderKeys } from "@/modules/agent/server/models";

// tasks read keys from the Trigger.dev environment, not .env.local or Vercel: a missing one is said once per run
export const warnMissingModelKeys = () => {
  const missing = missingProviderKeys();
  if (missing.length > 0) logger.warn("model providers skipped, key not set", { missing });
};
