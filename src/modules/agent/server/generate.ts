import "server-only";

import { generateText, type LanguageModelUsage, Output } from "ai";
import type { z } from "zod";

import { AiQuotaError, decideFallback } from "./lib/fallback";
import type { ModelEntry, ModelProvider } from "./models";

export interface GenerateStructuredInput<TSchema extends z.ZodType> {
  chain: ModelEntry[];
  schema: TSchema;
  system: string;
  prompt: string;
  maxOutputTokens?: number;
}

export interface GenerateStructuredResult<T> {
  output: T;
  usage: LanguageModelUsage;
  provider: ModelProvider;
  fellBack: boolean;
}

// one call per model, no sdk retries: a 429 retried three times would burn three requests of a free daily quota
export const generateStructured = async <TSchema extends z.ZodType>({
  chain,
  schema,
  system,
  prompt,
  maxOutputTokens = 2000,
}: GenerateStructuredInput<TSchema>): Promise<GenerateStructuredResult<z.infer<TSchema>>> => {
  let lastError: unknown;
  for (const [index, entry] of chain.entries()) {
    try {
      const result = await generateText({
        model: entry.create(),
        output: Output.object({ schema }),
        system,
        prompt,
        maxOutputTokens,
        temperature: 0.2,
        maxRetries: 0,
        providerOptions: entry.providerOptions,
      });
      return { output: result.output as z.infer<TSchema>, usage: result.totalUsage, provider: entry.provider, fellBack: index > 0 };
    } catch (error) {
      if (decideFallback(error) === "stop") throw error;
      lastError = error;
    }
  }
  throw new AiQuotaError({ cause: lastError });
};
