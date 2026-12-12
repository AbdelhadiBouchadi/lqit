import { createLoader, parseAsString } from "nuqs/server";

export const deepSearchParams = { batchId: parseAsString };
// «?lot=»: the French key in the url, the English one in code
export const deepSearchUrlKeys = { batchId: "lot" } as const;

export const loadDeepSearchParams = createLoader(deepSearchParams, { urlKeys: deepSearchUrlKeys });
