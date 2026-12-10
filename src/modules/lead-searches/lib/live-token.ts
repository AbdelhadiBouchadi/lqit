// the launch hands the run's read token to the run page in memory, never in the url; a reload asks getLiveToken
const tokens = new Map<string, { runId: string; publicAccessToken: string; expiresAt: number }>();
const TOKEN_TTL_MS = 10 * 60_000;

export const rememberLiveToken = (searchId: string, live: { runId: string; publicAccessToken: string }, now = Date.now()) => {
  tokens.set(searchId, { ...live, expiresAt: now + TOKEN_TTL_MS });
};

export const takeLiveToken = (searchId: string, now = Date.now()) => {
  const entry = tokens.get(searchId);
  if (!entry || entry.expiresAt < now) {
    tokens.delete(searchId);
    return null;
  }
  return { runId: entry.runId, publicAccessToken: entry.publicAccessToken };
};
