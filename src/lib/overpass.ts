import "server-only";

import { env } from "@/env";

export const OVERPASS_BACKOFF_MS = 30_000;
const OVERPASS_CLIENT_TIMEOUT_MS = 75_000;
const BUSY_STATUSES = new Set([429, 504]);

export type OverpassResult = { ok: true; json: unknown } | { ok: false; status: number | null };

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// the public instance asks clients to back off when busy: one retry after 30 s, then give up
export const postOverpass = async (query: string, { wait = sleep } = {}): Promise<OverpassResult> => {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(env.OVERPASS_URL, {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": env.OVERPASS_USER_AGENT },
        body: new URLSearchParams({ data: query }),
        signal: AbortSignal.timeout(OVERPASS_CLIENT_TIMEOUT_MS),
      });
      if (response.ok) return { ok: true, json: await response.json() };
      if (!BUSY_STATUSES.has(response.status) || attempt === 1) return { ok: false, status: response.status };
    } catch {
      if (attempt === 1) return { ok: false, status: null };
    }
    await wait(OVERPASS_BACKOFF_MS);
  }
  return { ok: false, status: null };
};
