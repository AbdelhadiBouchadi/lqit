import { logger, task } from "@trigger.dev/sdk";

import { checkAiChain } from "@/modules/agent/server/check-ai-chain";

// run by hand from the dashboard's Test tab, in each environment: tasks read their keys from Trigger.dev, not Vercel
export const checkAiChainTask = task({
  id: "check-ai-chain",
  maxDuration: 180,
  retry: { maxAttempts: 1 },
  run: async () => {
    const lines = await checkAiChain();
    for (const line of lines) logger.info(`${line.provider} ${line.modelId}: ${line.result}`, { ...line });
    return { lines };
  },
});
