import { createLoader, parseAsStringLiteral } from "nuqs/server";

import { ONBOARDING_STEPS } from "./constants";

export const onboardingParsers = {
  step: parseAsStringLiteral(ONBOARDING_STEPS).withDefault("site"),
};

// French in the url, English in the code
export const onboardingUrlKeys = { step: "etape" } as const;

export const loadOnboardingParams = createLoader(onboardingParsers, { urlKeys: onboardingUrlKeys });
