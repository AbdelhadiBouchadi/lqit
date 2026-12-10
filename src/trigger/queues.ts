import { queue } from "@trigger.dev/sdk";

// one model call at a time for the whole app keeps us under the free tiers' requests per minute
export const aiQueue = queue({ name: "ai", concurrencyLimit: 1 });

// one search at a time for the whole app: Overpass allows two slots per client and PSI and the models are shared
export const searchQueue = queue({ name: "lead-searches", concurrencyLimit: 1 });
