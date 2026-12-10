import { z } from "zod";

const PSI_ENDPOINT = "https://www.googleapis.com/pagespeedonline/v5/runPagespeed";
export const PSI_TIMEOUT_MS = 60_000;
export const PSI_CONCURRENCY = 4;

const psiResponseSchema = z.object({
  lighthouseResult: z
    .object({
      audits: z
        .object({
          "largest-contentful-paint": z.object({ numericValue: z.number().nonnegative().optional() }).optional(),
        })
        .optional(),
    })
    .optional(),
  loadingExperience: z
    .object({
      metrics: z
        .object({ LARGEST_CONTENTFUL_PAINT_MS: z.object({ percentile: z.number().nonnegative() }).optional() })
        .optional(),
    })
    .optional(),
});

// the lab value is measured on every call; field data exists only for busy sites
export const parsePsiLcp = (json: unknown): number | null => {
  const parsed = psiResponseSchema.safeParse(json);
  if (!parsed.success) return null;
  const lab = parsed.data.lighthouseResult?.audits?.["largest-contentful-paint"]?.numericValue;
  if (lab !== undefined) return Math.round(lab);
  return parsed.data.loadingExperience?.metrics?.LARGEST_CONTENTFUL_PAINT_MS?.percentile ?? null;
};

export const psiUrl = (siteUrl: string, apiKey?: string) => {
  const url = new URL(PSI_ENDPOINT);
  url.searchParams.set("url", siteUrl);
  url.searchParams.set("strategy", "mobile");
  url.searchParams.set("category", "performance");
  if (apiKey) url.searchParams.set("key", apiKey);
  return url.href;
};

export type PsiFetch = (url: string, init: { signal: AbortSignal }) => Promise<{ ok: boolean; json(): Promise<unknown> }>;

// the request carries only the site url; null on any failure, so the caller falls back to its own timing
export const createPsiClient =
  (fetchImpl: PsiFetch, apiKey?: string) =>
  async (siteUrl: string): Promise<number | null> => {
    try {
      const response = await fetchImpl(psiUrl(siteUrl, apiKey), { signal: AbortSignal.timeout(PSI_TIMEOUT_MS) });
      if (!response.ok) return null;
      return parsePsiLcp(await response.json());
    } catch {
      return null;
    }
  };

// runs fn on every item with at most `limit` in flight, keeping the input order
export const mapWithConcurrency = async <T, R>(items: readonly T[], limit: number, fn: (item: T, index: number) => Promise<R>) => {
  const results = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await fn(items[index] as T, index);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
};
