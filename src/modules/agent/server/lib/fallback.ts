import { APICallError, LoadAPIKeyError, NoObjectGeneratedError, RetryError } from "ai";
import { z } from "zod";

export type FallbackDecision = "next" | "stop";

// why a model was left behind; stored on run events and printed by the chain check, so plain keys
export type FailureReason = "quota" | "auth" | "server" | "timeout" | "unreachable" | "invalidOutput" | "badRequest" | "bug";

export interface FailedAttempt {
  provider: string;
  modelId: string;
  reason: FailureReason;
  status?: number;
}

export class AiQuotaError extends Error {
  readonly attempts: FailedAttempt[];
  // "time": the chain stopped because its time budget couldn't fit another attempt, not because every model failed
  readonly reason: "failed" | "time";

  constructor(attempts: FailedAttempt[] = [], options?: { cause?: unknown; reason?: "failed" | "time" }) {
    super("every model in the chain refused or failed", options);
    this.name = "AiQuotaError";
    this.attempts = attempts;
    this.reason = options?.reason ?? "failed";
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

// the sdk aborts with a DOMException named TimeoutError, sometimes wrapped as a provider error's cause
const isTimeout = (error: unknown): boolean => {
  for (let current = error, depth = 0; current && depth < 4; depth++) {
    if (current instanceof Error || current instanceof DOMException) {
      if (current.name === "TimeoutError" || current.name === "AbortError") return true;
      current = (current as { cause?: unknown }).cause;
    } else return false;
  }
  return false;
};

const reasonOfStatus = (status: number, responseBody: string | undefined): FailureReason => {
  if (status === 429) return "quota";
  if (status === 401 || status === 403) return "auth";
  // groq's best-effort json mode answers a schema miss with a 400: the model's fault, not our request's
  if (status === 400 && errorCodeOf(responseBody) === "json_validate_failed") return "invalidOutput";
  if (status === 400 || status === 413 || status === 422) return "badRequest";
  return "server";
};

export const classifyFailure = (error: unknown): { reason: FailureReason; status?: number } => {
  if (NoObjectGeneratedError.isInstance(error)) return { reason: "invalidOutput" };
  if (LoadAPIKeyError.isInstance(error)) return { reason: "auth" };
  const inner = RetryError.isInstance(error) ? error.lastError : error;
  if (APICallError.isInstance(inner)) {
    if (inner.statusCode === undefined) return { reason: isTimeout(inner) ? "timeout" : "unreachable" };
    return { reason: reasonOfStatus(inner.statusCode, inner.responseBody), status: inner.statusCode };
  }
  if (isTimeout(inner)) return { reason: "timeout" };
  return { reason: "bug" };
};

// a request the next model would refuse too (a 400 of ours) or a bug of ours stops the chain; quota, outages,
// timeouts, a bad key or a malformed answer are the provider's problem, so the next one gets a go
export const decideFallback = (error: unknown): FallbackDecision => {
  const { reason } = classifyFailure(error);
  return reason === "badRequest" || reason === "bug" ? "stop" : "next";
};
