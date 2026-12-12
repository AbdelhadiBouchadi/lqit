import { describe, expect, it, vi } from "vitest";

import { DEEP_END_RESERVE_MS } from "@/modules/deep-search/constants";

import { AiQuotaError } from "../lib/fallback";
import type { ModelEntry } from "../models";
import { BrowseBudgetError, createBrowseGenerate } from "./browse-generate";

type Generate = NonNullable<Parameters<typeof createBrowseGenerate>[0]["generate"]>;

const request = { messages: [{ role: "user", content: "page" }], responseFormat: { type: "json_schema", schema: { type: "object" } } } as never;
const model = (provider: ModelEntry["provider"]) => ({ provider, modelId: provider, create: () => undefined as never }) as ModelEntry;
const CHAIN = [model("google"), model("groq"), model("openrouter")];
// as runChain does: onAttempt right before each model that really starts
const fakeChain =
  (failures: number, then: "answer" | Error): Generate =>
  async (input) => {
    for (let index = 0; index < input.chain.length; index++) {
      input.onAttempt?.(input.chain[index]!);
      if (index < failures) continue;
      if (then instanceof Error) throw then;
      return answer as never;
    }
    throw new AiQuotaError([]);
  };

const answer = { output: { ok: true }, usage: { inputTokens: 1, outputTokens: 1 }, provider: "google", modelId: "m", fellBack: false, failures: [] };

describe("createBrowseGenerate", () => {
  it("gives the model chain only what is left of the session, minus the end reserve", async () => {
    const generate = vi.fn<Generate>(async () => answer as never);
    let clock = 1_000_000;
    const deadline = clock + 120_000;
    const browse = createBrowseGenerate({ chain: [], maxRequests: 5, deadline: () => deadline, now: () => clock, generate });
    await browse.browseGenerate(request);
    clock += 60_000;
    await browse.browseGenerate(request);
    expect(generate.mock.calls.map(([input]) => input.budgetMs)).toEqual([120_000 - DEEP_END_RESERVE_MS, 60_000 - DEEP_END_RESERVE_MS]);
  });

  it("calls no model once the session is about to end, and says time is up", async () => {
    const generate = vi.fn<Generate>(async () => answer as never);
    const browse = createBrowseGenerate({ chain: [], maxRequests: 5, deadline: () => 20_000, now: () => 0, generate });
    await expect(browse.browseGenerate(request)).rejects.toThrow();
    expect(generate).not.toHaveBeenCalled();
    expect(browse.timeUp()).toBe(true);
    expect(browse.exhausted()).toBe(false);
  });

  it("marks the budget stop, whatever class reaches the caller", async () => {
    const generate = vi.fn<Generate>(fakeChain(0, "answer"));
    const browse = createBrowseGenerate({ chain: CHAIN, maxRequests: 1, generate });
    await browse.browseGenerate(request);
    expect(browse.exhausted()).toBe(false);
    await expect(browse.browseGenerate(request)).rejects.toBeInstanceOf(BrowseBudgetError);
    expect(browse.exhausted()).toBe(true);
  });

  it("hands the chain only the requests left: with 14 of 15 used, one model", async () => {
    const generate = vi.fn<Generate>(fakeChain(0, "answer"));
    const browse = createBrowseGenerate({ chain: CHAIN, maxRequests: 15, generate });
    for (let call = 0; call < 14; call++) await browse.browseGenerate(request);
    await browse.browseGenerate(request);
    expect(generate.mock.calls.at(-1)?.[0].chain).toHaveLength(1);
    expect(browse.requests()).toBe(15);
  });

  it("counts only the attempts that ran when the chain stops early", async () => {
    const browse = createBrowseGenerate({ chain: CHAIN, maxRequests: 15, generate: fakeChain(0, new Error("400 bad request")) });
    await expect(browse.browseGenerate(request)).rejects.toThrow("400");
    expect(browse.requests()).toBe(1);
  });

  it("counts two failures and an answer as three", async () => {
    const browse = createBrowseGenerate({ chain: CHAIN, maxRequests: 15, generate: fakeChain(2, "answer") });
    await browse.browseGenerate(request);
    expect(browse.requests()).toBe(3);
  });

  it("reads every model failing as the AI budget too", async () => {
    const browse = createBrowseGenerate({ chain: CHAIN, maxRequests: 15, generate: fakeChain(3, "answer") });
    await expect(browse.browseGenerate(request)).rejects.toBeInstanceOf(AiQuotaError);
    expect(browse.exhausted()).toBe(true);
    expect(browse.requests()).toBe(3);
  });

  it("reads a chain stopped by the session clock as time up, not as the AI budget", async () => {
    const outOfTime = createBrowseGenerate({ chain: CHAIN, maxRequests: 15, generate: fakeChain(1, new AiQuotaError([], { reason: "time" })) });
    await expect(outOfTime.browseGenerate(request)).rejects.toBeInstanceOf(AiQuotaError);
    expect(outOfTime.timeUp()).toBe(true);
    expect(outOfTime.exhausted()).toBe(false);

    const failed = createBrowseGenerate({ chain: CHAIN, maxRequests: 15, generate: fakeChain(1, new AiQuotaError([], { reason: "failed" })) });
    await expect(failed.browseGenerate(request)).rejects.toBeInstanceOf(AiQuotaError);
    expect(failed.timeUp()).toBe(false);
    expect(failed.exhausted()).toBe(true);
  });
});
