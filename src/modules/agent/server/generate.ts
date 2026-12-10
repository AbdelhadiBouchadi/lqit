import "server-only";

import { generateText, type LanguageModelUsage, Output } from "ai";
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

// one call per model, no sdk retries: a 429 retried three times would burn three requests of a free daily quota
export const generateStructured = async <TSchema extends z.ZodType>({
  chain,
  schema,
  instructions,
  prompt,
  maxOutputTokens = 2000,
  timeoutMs = DEFAULT_TIMEOUT_MS,
}: GenerateStructuredInput<TSchema>): Promise<GenerateStructuredResult<z.infer<TSchema>>> => {
  const failures: FailedAttempt[] = [];
  let lastError: unknown;
  for (const entry of chain) {
    try {
      const result = await generateText({
        model: entry.create(),
        output: Output.object({ schema }),
        instructions,
        prompt,
        maxOutputTokens,
        temperature: 0.2,
        maxRetries: 0,
        timeout: { totalMs: timeoutMs },
        providerOptions: entry.providerOptions,
      });
      return {
        output: result.output as z.infer<TSchema>,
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
  throw new AiQuotaError(failures, { cause: lastError });
};
