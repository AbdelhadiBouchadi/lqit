import { APICallError, NoObjectGeneratedError, RetryError } from "ai";

export type FallbackDecision = "next" | "stop";

export class AiQuotaError extends Error {
  constructor(options?: { cause?: unknown }) {
    super("every model in the chain refused or failed", options);
    this.name = "AiQuotaError";
  }
}

const statusOf = (error: unknown): number | undefined => {
  const inner = RetryError.isInstance(error) ? error.lastError : error;
  return APICallError.isInstance(inner) ? inner.statusCode : undefined;
};

// 400 means our request is wrong and the next model would refuse it too; quota, outages, a bad key or a
// malformed answer are the provider's problem, so the next one gets a go
export const decideFallback = (error: unknown): FallbackDecision => {
  if (NoObjectGeneratedError.isInstance(error)) return "next";
  const status = statusOf(error);
  if (status === undefined) {
    const inner = RetryError.isInstance(error) ? error.lastError : error;
    return APICallError.isInstance(inner) ? "next" : "stop";
  }
  if (status === 400 || status === 413 || status === 422) return "stop";
  return "next";
};
