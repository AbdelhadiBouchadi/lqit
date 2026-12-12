import "server-only";

import { type FlexibleSchema, generateText, jsonSchema, type JSONSchema7, type LanguageModelUsage, Output } from "ai";
import type { z } from "zod";

import { AiQuotaError, classifyFailure, decideFallback, type FailedAttempt } from "./lib/fallback";
import type { ModelEntry, ModelProvider } from "./models";

export interface GenerateStructuredInput<TSchema extends z.ZodType> {
  chain: ModelEntry[];
  schema: TSchema;
  instructions: string;
  prompt: string;
  maxOutputTokens?: number;
  timeoutMs?: number;
  // what the calling task has left for every model together; the last fallback must still get a turn
  budgetMs?: number;
  // called right before a model is really asked, so a caller can count attempts that ran, not the chain's length
  onAttempt?: (entry: ModelEntry) => void;
}

export interface GenerateStructuredResult<T> {
  output: T;
  usage: LanguageModelUsage;
  provider: ModelProvider;
  modelId: string;
  fellBack: boolean;
  // the models tried before the one that answered, each with why it was left
  failures: FailedAttempt[];
}

const DEFAULT_TIMEOUT_MS = 90_000;
// room kept for the task to write its result, and the shortest attempt worth starting
export const BUDGET_MARGIN_MS = 5_000;

// trigger kills a run at maxDuration; 10 s stay for the task's own writes after the model
export const modelBudgetMs = (maxDurationS: number, spentMs = 0) => maxDurationS * 1000 - 10_000 - spentMs;

// null: too little budget left for another model, so the chain stops
export const attemptTimeoutMs = ({ timeoutMs, budgetMs, elapsedMs }: { timeoutMs: number; budgetMs?: number; elapsedMs: number }) => {
  if (budgetMs === undefined) return timeoutMs;
  const left = budgetMs - elapsedMs - BUDGET_MARGIN_MS;
  return left < BUDGET_MARGIN_MS ? null : Math.min(timeoutMs, left);
};

interface ChainInput<T> {
  chain: ModelEntry[];
  schema: FlexibleSchema<T>;
  instructions: string;
  prompt: string;
  maxOutputTokens?: number;
  timeoutMs?: number;
  budgetMs?: number;
  onAttempt?: (entry: ModelEntry) => void;
}

// one call per model, no sdk retries: a 429 retried three times would burn three requests of a free daily quota
const runChain = async <T>({
  chain,
  schema,
  instructions,
  prompt,
  maxOutputTokens = 2000,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  budgetMs,
  onAttempt,
}: ChainInput<T>): Promise<GenerateStructuredResult<T>> => {
  const failures: FailedAttempt[] = [];
  const startedAt = Date.now();
  let lastError: unknown;
  let outOfTime = false;
  for (const entry of chain) {
    const attemptMs = attemptTimeoutMs({ timeoutMs, budgetMs, elapsedMs: Date.now() - startedAt });
    if (attemptMs === null) {
      outOfTime = true;
      break;
    }
    onAttempt?.(entry);
    try {
      const result = await generateText({
        model: entry.create(),
        output: Output.object({ schema }),
        instructions,
        prompt,
        maxOutputTokens,
        temperature: 0.2,
        maxRetries: 0,
        timeout: { totalMs: attemptMs },
        providerOptions: entry.providerOptions,
      });
      return {
        output: result.output as T,
        usage: result.totalUsage,
        provider: entry.provider,
        modelId: entry.modelId,
        fellBack: failures.length > 0,
        failures,
      };
    } catch (error) {
      if (decideFallback(error) === "stop") throw error;
      failures.push({ provider: entry.provider, modelId: entry.modelId, ...classifyFailure(error) });
      lastError = error;
    }
  }
  throw new AiQuotaError(failures, { cause: lastError, reason: outOfTime ? "time" : "failed" });
};

export const generateStructured = <TSchema extends z.ZodType>(input: GenerateStructuredInput<TSchema>) =>
  runChain<z.infer<TSchema>>({ ...input, schema: input.schema as FlexibleSchema<z.infer<TSchema>> });

// for a caller that only has a JSON schema (Stagehand's requests); the output is checked again by that caller
export const generateJson = (input: Omit<GenerateStructuredInput<z.ZodType>, "schema"> & { schema: JSONSchema7 }) =>
  runChain<unknown>({ ...input, schema: jsonSchema<unknown>(input.schema) });
