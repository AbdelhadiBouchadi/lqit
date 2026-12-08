import { queue } from "@trigger.dev/sdk";

// one model call at a time for the whole app keeps us under the free tiers' requests per minute
export const aiQueue = queue({ name: "ai", concurrencyLimit: 1 });
