"use client";

import { useQueryStates } from "nuqs";

import { onboardingParsers, onboardingUrlKeys } from "../params";

export const useOnboardingStep = () => {
  const [{ step }, setParams] = useQueryStates(onboardingParsers, { urlKeys: onboardingUrlKeys, history: "push" });
  return [step, (next: typeof step) => setParams({ step: next })] as const;
};
