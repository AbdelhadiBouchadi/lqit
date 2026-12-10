import "server-only";

import { z } from "zod";

import { generateStructured } from "./generate";
import { classifyFailure } from "./lib/fallback";
import { distinctModels, type ModelRole, PROVIDER_KEY_NAMES } from "./models";

export type ChainCheckResult = "ok" | "429" | "auth" | "missing" | "error";

export interface ChainCheckLine {
  provider: string;
  modelId: string;
  keyName: string;
  roles: ModelRole[];
  result: ChainCheckResult;
  detail?: string;
}

const pingSchema = z.object({
  city: z.string().describe("The city named in the prompt"),
  country: z.string().describe("Its country"),
});

// one tiny structured call per distinct model (four today, six at most), so the check costs almost nothing
export const checkAiChain = async (): Promise<ChainCheckLine[]> => {
  const lines: ChainCheckLine[] = [];
  for (const { entry, roles, hasKey } of distinctModels()) {
    const line = { provider: entry.provider, modelId: entry.modelId, keyName: PROVIDER_KEY_NAMES[entry.provider], roles };
    if (!hasKey) {
      lines.push({ ...line, result: "missing" });
      continue;
    }
    try {
      await generateStructured({
        chain: [entry],
        schema: pingSchema,
        instructions: "Answer with the city and its country.",
        prompt: "Casablanca",
        maxOutputTokens: 400,
        timeoutMs: 30_000,
      });
      lines.push({ ...line, result: "ok" });
    } catch (error) {
      // a one-model chain rethrows the real cause inside AiQuotaError
      const cause = error instanceof Error && "attempts" in error ? (error.cause ?? error) : error;
      const { reason, status } = classifyFailure(cause);
      const result: ChainCheckResult = reason === "quota" ? "429" : reason === "auth" ? "auth" : "error";
      // the provider's own words say whether a model id is gone or a schema is refused; they never echo the key
      const message = cause instanceof Error ? cause.message.replace(/\s+/g, " ").slice(0, 200) : "";
      lines.push({ ...line, result, detail: [status ? `${reason} ${status}` : reason, message].filter(Boolean).join(": ") });
    }
  }
  return lines;
};
