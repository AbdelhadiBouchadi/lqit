import { queue } from "@trigger.dev/sdk";

// one model call at a time for the whole app keeps us under the free tiers' requests per minute
export const aiQueue = queue({ name: "ai", concurrencyLimit: 1 });

// one search at a time for the whole app: Overpass allows two slots per client and PSI and the models are shared
export const searchQueue = queue({ name: "lead-searches", concurrencyLimit: 1 });

// one browser at a time for the whole app: the free plan allows 3, but one at a time keeps the monthly hour in check
export const browserQueue = queue({ name: "browser", concurrencyLimit: 1 });
