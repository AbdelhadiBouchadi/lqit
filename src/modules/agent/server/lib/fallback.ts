import { APICallError, NoObjectGeneratedError, RetryError } from "ai";
import { z } from "zod";

export type FallbackDecision = "next" | "stop";

export class AiQuotaError extends Error {
  constructor(options?: { cause?: unknown }) {
    super("every model in the chain refused or failed", options);
    this.name = "AiQuotaError";
  }
}

// the groq provider's error schema drops `code`, so it is read from the raw body
const providerErrorBody = z.object({ error: z.object({ code: z.string() }) });

const errorCodeOf = (responseBody: string | undefined): string | undefined => {
  if (!responseBody) return undefined;
  try {
    return providerErrorBody.safeParse(JSON.parse(responseBody)).data?.error.code;
  } catch {
    return undefined;
  }
};

// 400 means our request is wrong and the next model would refuse it too; quota, outages, a bad key or a
// malformed answer are the provider's problem, so the next one gets a go
export const decideFallback = (error: unknown): FallbackDecision => {
  if (NoObjectGeneratedError.isInstance(error)) return "next";
  const inner = RetryError.isInstance(error) ? error.lastError : error;
  if (!APICallError.isInstance(inner)) return "stop";
  const status = inner.statusCode;
  if (status === undefined) return "next";
  // groq's best-effort json mode answers a schema miss with a 400: the model's fault, not our request's
  if (status === 400 && errorCodeOf(inner.responseBody) === "json_validate_failed") return "next";
  if (status === 400 || status === 413 || status === 422) return "stop";
  return "next";
};
